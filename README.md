Blanket Run

Smart Blanket and Jacket Collection & Delivery Management System

Overview

Blanket Run is a cloud-based donation and delivery management system designed to help volunteer groups organize donated blankets and jackets and distribute them to shelters in need.

The platform connects collection points, shelters and volunteers through a centralized system. It allows users to view available stock at collection points, check shelter requirements and manage volunteer pickup assignments.

The system focuses on maintaining accurate inventory, preventing duplicate task allocation and handling changes in shelter requirements during the delivery process.

Project Objectives

- To organize donated blankets and jackets across multiple collection points.
- To provide visibility into available stock at each collection point.
- To display shelter requirements and identify shortages.
- To coordinate volunteers for pickup and delivery activities.
- To prevent multiple volunteers from claiming the same donation bundle.
- To maintain accurate inventory during simultaneous pickup operations.
- To handle changes in shelter requirements during ongoing deliveries.
- To improve transparency and coordination throughout the donation process.

Main Features

1. Collection Point Management: Maintains information about collection points and the quantity of blankets and jackets available at each location.
2. Inventory Management: Tracks available, reserved and collected donation stock.
3. Shelter Requirement Management: Allows shelters to submit and update their requirements for blankets and jackets.
4. Volunteer Management: Maintains volunteer information and displays available pickup tasks.
5. Pickup Task Allocation: Allows volunteers to view and claim available donation bundles.
6. Duplicate Claim Prevention: Prevents two volunteers from claiming the same bundle through conditional database updates.
7. Real-Time Stock Updates: Updates inventory when donation bundles are reserved, collected or delivered.
8. Dynamic Requirement Handling: Handles changes in shelter requirements while deliveries are in progress.
9. Delivery Tracking: Tracks pickup and delivery progress.
10. Notifications: Sends important updates regarding task assignments, stock changes and delivery activities.
11. Admin Dashboard: Provides an overview of collection points, inventory, shelter requirements, volunteers and delivery assignments.

AWS Technologies Used

AWS Service| Purpose
AWS Amplify| Hosts and deploys the Blanket Run frontend website.
AWS Lambda| Processes backend operations, inventory updates, task allocation and delivery management.
Amazon DynamoDB| Stores collection point details, inventory, shelter requirements, volunteer information and pickup records.
Amazon SNS| Sends notifications about important system activities and delivery updates.

System Workflow

1. Website Access: Users access the Blanket Run platform hosted on AWS Amplify.
2. Collection Point Inventory: The system displays available blankets and jackets at different collection points.
3. Shelter Requirements: Shelters submit their requirements, including item types and quantities needed.
4. Requirement Matching: The system compares available donation stock with shelter requirements to identify suitable deliveries.
5. Pickup Task Creation: Available donation bundles are converted into pickup tasks for volunteers.
6. Volunteer Task Claiming: Volunteers view available tasks and claim the bundles they can collect.
7. Duplicate Claim Prevention: AWS Lambda checks task availability and uses conditional updates in Amazon DynamoDB to ensure that only one volunteer can claim a particular bundle.
8. Inventory Updates: The system updates stock when bundles are reserved, picked up or delivered.
9. Changing Shelter Requirements: If a shelter changes its requirements during an ongoing delivery, the system processes the updated information and allows the delivery assignment to be reviewed.
10. Notifications: Amazon SNS sends relevant notifications about pickup assignments, inventory changes and delivery updates.
11. Admin Monitoring: Administrators monitor the complete collection, allocation and delivery process through the dashboard.

Handling Critical Challenges

1. Duplicate Pickup Allocation

One of the major challenges is preventing two volunteers from claiming the same donation bundle.

For example, if two volunteers attempt to claim the same bundle simultaneously:

- AWS Lambda processes both requests.
- Amazon DynamoDB performs a conditional update.
- Only one request successfully changes the bundle status from Available to Claimed.
- The other request is rejected because the bundle is no longer available.

This prevents duplicate allocation and incorrect stock records.

2. Accurate Inventory Management

Inventory must remain accurate when multiple volunteers collect donations from the same collection point.

The system maintains stock information and updates quantities whenever bundles are reserved, picked up or delivered.

Conditional database updates help prevent stock from being allocated beyond the available quantity.

3. Changing Shelter Requirements

Shelter requirements may change while a volunteer is already on the way to deliver a donation.

For example:

- A shelter initially requests 10 blankets.
- A volunteer is assigned a delivery of 10 blankets.
- The shelter updates its requirement to 6 blankets.

The system records the updated requirement and allows the administrator to review the existing assignment and decide how to handle the remaining items.

The system must not silently cancel an ongoing delivery or allocate the same stock twice.

Delivery Status Lifecycle

The system maintains the following pickup and delivery statuses:

Available → Claimed → Picked Up → In Transit → Delivered

- Available: Donation bundle is available for volunteers to claim.
- Claimed: A volunteer has successfully claimed the pickup task.
- Picked Up: The donation bundle has been collected from the collection point.
- In Transit: The donation is being transported to the assigned shelter.
- Delivered: The donation has reached the shelter.

Admin Dashboard

The administrator can monitor:

- Total collection points.
- Available blankets and jackets.
- Reserved and collected donation bundles.
- Shelter requirements.
- Registered volunteers.
- Available pickup tasks.
- Claimed pickup tasks.
- Ongoing deliveries.
- Completed deliveries.
- Inventory changes and allocation records.

Project Repository

Repository Name: "DuoDevelopers_blanket-run"

Project Structure

DuoDevelopers_blanket-run/
│
├── frontend/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── donor.html
│   ├── volunteer.html
│   ├── shelter.html
│   ├── admin.html
│   ├── style.css
│   └── script.js
│
├── backend/
│   ├── inventory/
│   ├── shelters/
│   ├── volunteers/
│   ├── pickup-tasks/
│   └── deliveries/
│
├── database/
│   └── schema.md
│
├── docs/
│   ├── workflow.md
│   └── architecture.md
│
├── README.md
└── .gitignore

Expected Outcome

Blanket Run aims to provide an organized and reliable platform for managing donated blankets and jackets. By connecting collection points, shelters and volunteers, the system helps ensure that available donations are allocated efficiently and delivered according to actual requirements.

Using AWS cloud services, the platform addresses important challenges such as duplicate pickup allocation, inaccurate inventory and changing shelter requirements, improving the overall efficiency of winter donation distribution.

---

Project Name: Blanket Run
Repository: DuoDevelopers_blanket-run
AWS Technologies: AWS Amplify, AWS Lambda, Amazon DynamoDB and Amazon SNS
