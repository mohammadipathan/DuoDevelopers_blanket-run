import json
import os
import uuid
import logging
from datetime import datetime, timezone

import boto3
from botocore.exceptions import ClientError

logger = logging.getLogger()
logger.setLevel(logging.INFO)

dynamodb = boto3.resource("dynamodb")
sns = boto3.client("sns")

DONATIONS = dynamodb.Table(os.environ["DONATIONS_TABLE"])
SHELTERS = dynamodb.Table(os.environ["SHELTERS_TABLE"])
VOLUNTEERS = dynamodb.Table(os.environ["VOLUNTEERS_TABLE"])
DELIVERIES = dynamodb.Table(os.environ["DELIVERIES_TABLE"])

SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")

ALLOWED_STATUSES = [
    "CLAIMED",
    "PICKED_UP",
    "IN_TRANSIT",
    "DELIVERED"
]


def response(status, body):
    return {
        "statusCode": status,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS"
        },
        "body": json.dumps(body, default=str)
    }


def get_body(event):
    body = event.get("body")

    if not body:
        return {}

    if isinstance(body, str):
        return json.loads(body)

    return body


def scan_all(table):
    items = []
    result = table.scan()
    items.extend(result.get("Items", []))

    while "LastEvaluatedKey" in result:
        result = table.scan(
            ExclusiveStartKey=result["LastEvaluatedKey"]
        )
        items.extend(result.get("Items", []))

    return items


def notify(message):
    if not SNS_TOPIC_ARN:
        return

    try:
        sns.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject="WarmthBridge Update",
            Message=message
        )
    except Exception:
        logger.exception("SNS notification failed")


def create_donation(data):
    required = ["donor", "itemType", "quantity", "location"]

    if any(not data.get(field) for field in required):
        return response(400, {"error": "Missing donation information"})

    quantity = int(data["quantity"])

    if quantity < 1:
        return response(400, {"error": "Quantity must be positive"})

    item = {
        "id": str(uuid.uuid4()),
        "donor": str(data["donor"]),
        "itemType": str(data["itemType"]),
        "quantity": quantity,
        "location": str(data["location"]),
        "status": "AVAILABLE",
        "createdAt": datetime.now(timezone.utc).isoformat()
    }

    DONATIONS.put_item(Item=item)

    notify(
        f"New donation: {quantity} {item['itemType']} "
        f"from {item['donor']}."
    )

    return response(201, {
        "message": "Donation added successfully",
        "donation": item
    })


def get_donations():
    return response(200, {
        "donations": scan_all(DONATIONS)
    })


def create_shelter(data):
    required = ["name", "location", "need"]

    if any(not data.get(field) for field in required):
        return response(400, {"error": "Missing shelter information"})

    need = int(data["need"])

    if need < 1:
        return response(400, {"error": "Required quantity must be positive"})

    item = {
        "id": str(uuid.uuid4()),
        "name": str(data["name"]),
        "location": str(data["location"]),
        "need": need,
        "email": str(data.get("email", "")),
        "createdAt": datetime.now(timezone.utc).isoformat()
    }

    SHELTERS.put_item(Item=item)

    notify(f"New shelter registered: {item['name']}.")

    return response(201, {
        "message": "Shelter registered successfully",
        "shelter": item
    })


def get_shelters():
    return response(200, {
        "shelters": scan_all(SHELTERS)
    })


def create_volunteer(data):
    required = ["name", "phone"]

    if any(not data.get(field) for field in required):
        return response(400, {"error": "Volunteer name and phone required"})

    item = {
        "id": str(uuid.uuid4()),
        "name": str(data["name"]),
        "phone": str(data["phone"]),
        "createdAt": datetime.now(timezone.utc).isoformat()
    }

    VOLUNTEERS.put_item(Item=item)

    return response(201, {
        "message": "Volunteer registered",
        "volunteer": item
    })


def get_volunteers():
    return response(200, {
        "volunteers": scan_all(VOLUNTEERS)
    })


def get_inventory():
    donations = scan_all(DONATIONS)

    inventory = {}

    for donation in donations:
        if donation.get("status") != "AVAILABLE":
            continue

        item_type = donation.get("itemType", "Other")

        inventory[item_type] = (
            inventory.get(item_type, 0)
            + int(donation.get("quantity", 0))
        )

    return response(200, {
        "inventory": inventory
    })


def claim_donation(donation_id, data):
    volunteer_id = data.get("volunteerId")
    volunteer_name = data.get("volunteerName")

    if not volunteer_id or not volunteer_name:
        return response(400, {
            "error": "Volunteer ID and name are required"
        })

    volunteer = VOLUNTEERS.get_item(
        Key={"id": volunteer_id}
    ).get("Item")

    if not volunteer:
        return response(404, {
            "error": "Volunteer not registered"
        })

    donation = DONATIONS.get_item(
        Key={"id": donation_id}
    ).get("Item")

    if not donation:
        return response(404, {
            "error": "Donation not found"
        })

    delivery_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    delivery = {
        "id": delivery_id,
        "donationId": donation_id,
        "volunteerId": volunteer_id,
        "volunteerName": volunteer_name,
        "status": "CLAIMED",
        "destination": str(data.get("destination", "")),
        "createdAt": now
    }

    try:
        dynamodb.meta.client.transact_write_items(
            TransactItems=[
                {
                    "Update": {
                        "TableName": DONATIONS.table_name,
                        "Key": {"id": {"S": donation_id}},
                        "UpdateExpression": "SET #status = :claimed",
                        "ConditionExpression": "#status = :available",
                        "ExpressionAttributeNames": {
                            "#status": "status"
                        },
                        "ExpressionAttributeValues": {
                            ":claimed": {"S": "CLAIMED"},
                            ":available": {"S": "AVAILABLE"}
                        }
                    }
                },
                {
                    "Put": {
                        "TableName": DELIVERIES.table_name,
                        "Item": {
                            "id": {"S": delivery_id},
                            "donationId": {"S": donation_id},
                            "volunteerId": {"S": volunteer_id},
                            "volunteerName": {"S": volunteer_name},
                            "status": {"S": "CLAIMED"},
                            "destination": {
                                "S": str(data.get("destination", ""))
                            },
                            "createdAt": {"S": now}
                        },
                        "ConditionExpression": "attribute_not_exists(id)"
                    }
                }
            ]
        )

    except ClientError as error:
        code = error.response["Error"]["Code"]

        if code == "TransactionCanceledException":
            return response(409, {
                "error": "Donation is already claimed or unavailable"
            })

        logger.exception("Claim failed")
        return response(500, {"error": "Unable to claim donation"})

    notify(
        f"{volunteer_name} claimed donation {donation_id}."
    )

    return response(201, {
        "message": "Donation claimed successfully",
        "delivery": delivery
    })


def get_deliveries():
    return response(200, {
        "deliveries": scan_all(DELIVERIES)
    })


def update_delivery(delivery_id, data):
    new_status = data.get("status")

    if new_status not in ALLOWED_STATUSES:
        return response(400, {"error": "Invalid delivery status"})

    delivery = DELIVERIES.get_item(
        Key={"id": delivery_id}
    ).get("Item")

    if not delivery:
        return response(404, {"error": "Delivery not found"})

    current_status = delivery["status"]

    valid_next = {
        "CLAIMED": "PICKED_UP",
        "PICKED_UP": "IN_TRANSIT",
        "IN_TRANSIT": "DELIVERED"
    }

    if valid_next.get(current_status) != new_status:
        return response(400, {
            "error": f"Cannot move from {current_status} to {new_status}"
        })

    try:
        dynamodb.meta.client.transact_write_items(
            TransactItems=[
                {
                    "Update": {
                        "TableName": DELIVERIES.table_name,
                        "Key": {"id": {"S": delivery_id}},
                        "UpdateExpression": "SET #status = :new",
                        "ConditionExpression": "#status = :old",
                        "ExpressionAttributeNames": {
                            "#status": "status"
                        },
                        "ExpressionAttributeValues": {
                            ":new": {"S": new_status},
                            ":old": {"S": current_status}
                        }
                    }
                },
                {
                    "Update": {
                        "TableName": DONATIONS.table_name,
                        "Key": {"id": {"S": delivery["donationId"]}},
                        "UpdateExpression": "SET #status = :new",
                        "ConditionExpression": "#status = :old",
                        "ExpressionAttributeNames": {
                            "#status": "status"
                        },
                        "ExpressionAttributeValues": {
                            ":new": {"S": new_status},
                            ":old": {"S": current_status}
                        }
                    }
                }
            ]
        )

    except ClientError:
        logger.exception("Delivery update failed")
        return response(409, {
            "error": "Delivery was updated by another request"
        })

    notify(
        f"Delivery {delivery_id} updated to {new_status}."
    )

    return response(200, {
        "message": "Delivery updated",
        "status": new_status
    })


def dashboard():
    donations = scan_all(DONATIONS)
    deliveries = scan_all(DELIVERIES)
    shelters = scan_all(SHELTERS)

    return response(200, {
        "availableDonations": sum(
            1 for x in donations
            if x.get("status") == "AVAILABLE"
        ),
        "activeDeliveries": sum(
            1 for x in deliveries
            if x.get("status") in [
                "CLAIMED", "PICKED_UP", "IN_TRANSIT"
            ]
        ),
        "registeredShelters": len(shelters),
        "deliveredBundles": sum(
            1 for x in deliveries
            if x.get("status") == "DELIVERED"
        )
    })


def lambda_handler(event, context):
    try:
        method = event.get(
            "requestContext", {}
        ).get("http", {}).get("method", "GET")

        path = event.get("rawPath", "/").rstrip("/") or "/"

        if method == "OPTIONS":
            return response(200, {"message": "CORS enabled"})

        data = get_body(event)

        if method == "GET" and path == "/":
            return response(200, {
                "application": "WarmthBridge",
                "status": "Running",
                "version": "1.0"
            })

        if method == "GET" and path == "/dashboard":
            return dashboard()

        if method == "POST" and path == "/donations":
            return create_donation(data)

        if method == "GET" and path == "/donations":
            return get_donations()

        if method == "POST" and path == "/shelters":
            return create_shelter(data)

        if method == "GET" and path == "/shelters":
            return get_shelters()

        if method == "POST" and path == "/volunteers":
            return create_volunteer(data)

        if method == "GET" and path == "/volunteers":
            return get_volunteers()

        if method == "GET" and path == "/inventory":
            return get_inventory()

        if method == "GET" and path == "/deliveries":
            return get_deliveries()

        parts = path.strip("/").split("/")

        if (
            method == "POST"
            and len(parts) == 3
            and parts[0] == "donations"
            and parts[2] == "claim"
        ):
            return claim_donation(parts[1], data)

        if (
            method == "PATCH"
            and len(parts) == 3
            and parts[0] == "deliveries"
            and parts[2] == "status"
        ):
            return update_delivery(parts[1], data)

        return response(404, {"error": "Route not found"})

    except ValueError:
        return response(400, {"error": "Invalid request JSON"})

    except Exception:
        logger.exception("Unexpected Lambda error")
        return response(500, {"error": "Internal server error"})
