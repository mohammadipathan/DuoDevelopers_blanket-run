const API_URL = "https://0udvdu2j1l.execute-api.ap-southeast-2.amazonaws.com";

let donationsData = [];
let sheltersData = [];
let volunteersData = [];
let deliveriesData = [];

const $ = (id) => document.getElementById(id);

function notify(message, error = false) {
    const box = $("notification");
    box.textContent = message;
    box.className = "notification show" + (error ? " error" : "");

    setTimeout(() => {
        box.className = "notification";
    }, 3500);
}

async function apiRequest(path, method = "GET", data = null) {
    const options = {
        method,
        headers: {
            "Content-Type": "application/json"
        }
    };

    if (data !== null) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(API_URL + path, options);

    const text = await response.text();
    let result = {};

    try {
        result = text ? JSON.parse(text) : {};
    } catch {
        result = { message: text };
    }

    if (!response.ok) {
        throw new Error(result.error || result.message || `Request failed: ${response.status}`);
    }

    return result;
}

function getArray(result, ...keys) {
    if (Array.isArray(result)) return result;

    for (const key of keys) {
        if (Array.isArray(result?.[key])) return result[key];
    }

    if (Array.isArray(result?.body)) return result.body;

    if (typeof result?.body === "string") {
        try {
            const parsed = JSON.parse(result.body);
            return getArray(parsed, ...keys);
        } catch {}
    }

    return [];
}

function getId(item) {
    return item.id || item.donationId || item.donation_id ||
        item.shelterId || item.volunteerId || item.deliveryId || "";
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function badge(status) {
    const value = String(status || "AVAILABLE").toUpperCase();
    const className = value.toLowerCase();

    return `<span class="badge ${className}">${escapeHTML(value.replaceAll("_", " "))}</span>`;
}

function showSection(sectionId) {
    document.querySelectorAll(".content-section").forEach(section => {
        section.classList.toggle("active", section.id === sectionId);
    });

    document.querySelectorAll(".nav-link").forEach(link => {
        link.classList.toggle("active", link.dataset.section === sectionId);
    });

    if (sectionId === "dashboard") loadDashboard();
    if (sectionId === "donations") loadDonations();
    if (sectionId === "shelters") loadShelters();
    if (sectionId === "volunteers") loadVolunteers();
    if (sectionId === "deliveries") loadDeliveries();
    if (sectionId === "inventory") loadInventory();
}

document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        showSection(link.dataset.section);
        history.replaceState(null, "", "#" + link.dataset.section);
    });
});

function renderRecentDonations() {
    const target = $("recentDonations");

    if (!donationsData.length) {
        target.innerHTML = `<tr><td colspan="5" class="empty-state">No donations registered yet.</td></tr>`;
        return;
    }

    target.innerHTML = donationsData.slice(0, 5).map(item => `
        <tr>
            <td>${escapeHTML(item.donor)}</td>
            <td>${escapeHTML(item.itemType)}</td>
            <td>${escapeHTML(item.quantity)}</td>
            <td>${escapeHTML(item.location)}</td>
            <td>${badge(item.status)}</td>
        </tr>
    `).join("");
}

async function loadDashboard() {
    try {
        const results = await Promise.all([
            apiRequest("/dashboard"),
            apiRequest("/donations"),
            apiRequest("/shelters"),
            apiRequest("/volunteers"),
            apiRequest("/deliveries")
        ]);

        const dashboard = results[0] || {};

        donationsData = getArray(results[1], "donations", "items");
        sheltersData = getArray(results[2], "shelters", "items");
        volunteersData = getArray(results[3], "volunteers", "items");
        deliveriesData = getArray(results[4], "deliveries", "items");

        const stats = dashboard.stats || dashboard;

        $("totalDonations").textContent =
            stats.totalDonations ?? donationsData.length;

        $("totalShelters").textContent =
            stats.totalShelters ?? sheltersData.length;

        $("totalVolunteers").textContent =
            stats.totalVolunteers ?? volunteersData.length;

        $("totalDeliveries").textContent =
            stats.totalDeliveries ?? deliveriesData.length;

        const stock = donationsData.reduce((sum, item) => {
            const status = String(item.status || "AVAILABLE").toUpperCase();
            return sum + (status === "AVAILABLE" ? Number(item.quantity || 0) : 0);
        }, 0);

        $("availableStock").textContent =
            stats.availableStock ?? stock;

        renderRecentDonations();

    } catch (error) {
        console.error("Dashboard error:", error);
        notify("Could not load dashboard: " + error.message, true);
    }
}

/* DONATIONS */

async function loadDonations() {
    try {
        const result = await apiRequest("/donations");
        donationsData = getArray(result, "donations", "items");

        const target = $("donationsList");

        if (!donationsData.length) {
            target.innerHTML = `<tr><td colspan="6" class="empty-state">No donations found.</td></tr>`;
            return;
        }

        target.innerHTML = donationsData.map(item => {
            const id = getId(item);
            const status = String(item.status || "AVAILABLE").toUpperCase();

            return `
                <tr>
                    <td>${escapeHTML(item.donor)}</td>
                    <td>${escapeHTML(item.itemType)}</td>
                    <td>${escapeHTML(item.quantity)}</td>
                    <td>${escapeHTML(item.location)}</td>
                    <td>${badge(status)}</td>
                    <td>
                        ${status === "AVAILABLE"
                            ? `<button class="action-btn" onclick="claimDonation('${escapeHTML(id)}')">Claim</button>`
                            : "—"}
                    </td>
                </tr>
            `;
        }).join("");

    } catch (error) {
        console.error(error);
        $("donationsList").innerHTML =
            `<tr><td colspan="6">Unable to load donations.</td></tr>`;
        notify(error.message, true);
    }
}

$("donationForm").addEventListener("submit", async event => {
    event.preventDefault();

    const donation = {
        donor: $("donor").value.trim(),
        itemType: $("itemType").value,
        quantity: Number($("quantity").value),
        location: $("donationLocation").value.trim()
    };

    try {
        await apiRequest("/donations", "POST", donation);
        $("donationForm").reset();

        notify("Donation added successfully!");
        await loadDonations();
        await loadDashboard();
        await loadInventory();

    } catch (error) {
        notify("Donation failed: " + error.message, true);
    }
});

/* SHELTERS */

async function loadShelters() {
    try {
        const result = await apiRequest("/shelters");
        sheltersData = getArray(result, "shelters", "items");

        $("sheltersList").innerHTML = sheltersData.length
            ? sheltersData.map(item => `
                <tr>
                    <td>${escapeHTML(item.name)}</td>
                    <td>${escapeHTML(item.location)}</td>
                    <td>${escapeHTML(item.need)}</td>
                    <td>${escapeHTML(item.email)}</td>
                </tr>
            `).join("")
            : `<tr><td colspan="4" class="empty-state">No shelters registered.</td></tr>`;

    } catch (error) {
        notify("Shelter loading failed: " + error.message, true);
    }
}

$("shelterForm").addEventListener("submit", async event => {
    event.preventDefault();

    const shelter = {
        name: $("shelterName").value.trim(),
        location: $("shelterLocation").value.trim(),
        need: Number($("shelterNeed").value),
        email: $("shelterEmail").value.trim()
    };

    try {
        await apiRequest("/shelters", "POST", shelter);
        $("shelterForm").reset();

        notify("Shelter registered successfully!");
        await loadShelters();
        await loadDashboard();

    } catch (error) {
        notify("Shelter registration failed: " + error.message, true);
    }
});

/* VOLUNTEERS */

async function loadVolunteers() {
    try {
        const result = await apiRequest("/volunteers");
        volunteersData = getArray(result, "volunteers", "items");

        $("volunteersList").innerHTML = volunteersData.length
            ? volunteersData.map(item => `
                <tr>
                    <td>${escapeHTML(item.name)}</td>
                    <td>${escapeHTML(item.phone)}</td>
                    <td>${escapeHTML(item.availability || "Available")}</td>
                </tr>
            `).join("")
            : `<tr><td colspan="3" class="empty-state">No volunteers registered.</td></tr>`;

    } catch (error) {
        notify("Volunteer loading failed: " + error.message, true);
    }
}

$("volunteerForm").addEventListener("submit", async event => {
    event.preventDefault();

    const volunteer = {
        name: $("volunteerName").value.trim(),
        phone: $("volunteerPhone").value.trim()
    };

    try {
        await apiRequest("/volunteers", "POST", volunteer);
        $("volunteerForm").reset();

        notify("Volunteer registered successfully!");
        await loadVolunteers();
        await loadDashboard();

    } catch (error) {
        notify("Volunteer registration failed: " + error.message, true);
    }
});

/* CLAIM DONATION */

async function claimDonation(id) {
    if (!id) {
        notify("Donation ID is missing. Check the backend response.", true);
        return;
    }

    if (!confirm("Do you want to claim this donation?")) return;

    const volunteerId = prompt("Enter the registered Volunteer ID:");
    if (!volunteerId) return;

    const shelterId = prompt("Enter the registered Shelter ID:");
    if (!shelterId) return;

    try {
        await apiRequest(
            `/donations/${encodeURIComponent(id)}/claim`,
            "POST",
            {
                volunteerId,
                shelterId
            }
        );

        notify("Donation claimed successfully!");

        await loadDonations();
        await loadDeliveries();
        await loadDashboard();
        await loadInventory();

    } catch (error) {
        notify("Claim failed: " + error.message, true);
    }
}

/* DELIVERIES */

async function loadDeliveries() {
    try {
        const result = await apiRequest("/deliveries");
        deliveriesData = getArray(result, "deliveries", "items");

        $("deliveriesList").innerHTML = deliveriesData.length
            ? deliveriesData.map(item => `
                <tr>
                    <td>${escapeHTML(getId(item))}</td>
                    <td>${escapeHTML(item.donationId || item.donation_id)}</td>
                    <td>${escapeHTML(item.volunteerId || item.volunteer)}</td>
                    <td>${escapeHTML(item.shelterId || item.shelter)}</td>
                    <td>${escapeHTML(item.quantity)}</td>
                    <td>
                        ${badge(item.status)}
                        <br><br>
                        ${String(item.status).toUpperCase() !== "DELIVERED"
                            ? `<button class="action-btn" onclick="advanceDelivery('${escapeHTML(getId(item))}', '${escapeHTML(item.status)}')">Update Status</button>`
                            : ""}
                    </td>
                </tr>
            `).join("")
            : `<tr><td colspan="6" class="empty-state">No deliveries found.</td></tr>`;

    } catch (error) {
        notify("Delivery loading failed: " + error.message, true);
    }
}

async function advanceDelivery(id, currentStatus) {
    const stages = ["CLAIMED", "PICKED_UP", "IN_TRANSIT", "DELIVERED"];
    const current = String(currentStatus || "").toUpperCase();
    const nextIndex = stages.indexOf(current) + 1;

    if (!id || nextIndex <= 0 || nextIndex >= stages.length) {
        notify("Cannot determine the next delivery status.", true);
        return;
    }

    const nextStatus = stages[nextIndex];

    if (!confirm("Change delivery status to " + nextStatus + "?")) return;

    try {
        await apiRequest(
            `/deliveries/${encodeURIComponent(id)}/status`,
            "PATCH",
            { status: nextStatus }
        );

        notify("Delivery status updated to " + nextStatus);

        await loadDeliveries();
        await loadDashboard();
        await loadInventory();

    } catch (error) {
        notify("Status update failed: " + error.message, true);
    }
}

/* INVENTORY */

async function loadInventory() {
    try {
        const result = await apiRequest("/inventory");
        const items = getArray(result, "inventory", "items", "stock");

        const target = $("inventoryList");

        if (items.length) {
            target.innerHTML = items.map(item => `
                <tr>
                    <td>${escapeHTML(item.itemType || item.item || item.name)}</td>
                    <td>${escapeHTML(item.availableQuantity ?? item.quantity ?? item.available)}</td>
                </tr>
            `).join("");

            const total = items.reduce((sum, item) =>
                sum + Number(item.availableQuantity ?? item.quantity ?? item.available ?? 0), 0);

            $("inventoryTotal").textContent =
                result.totalAvailable ?? result.availableStock ?? total;

        } else {
            const total = Number(
                result.totalAvailable ?? result.availableStock ?? result.total ?? 0
            );

            $("inventoryTotal").textContent = total;

            target.innerHTML = `
                <tr>
                    <td>All Available Items</td>
                    <td>${total}</td>
                </tr>
            `;
        }

        $("availableStock").textContent =
            result.totalAvailable ?? result.availableStock ?? $("inventoryTotal").textContent;

    } catch (error) {
        console.error(error);
        $("inventoryList").innerHTML =
            `<tr><td colspan="2">Unable to load inventory.</td></tr>`;
        notify("Inventory loading failed: " + error.message, true);
    }
}

/* INITIAL LOAD */

async function initializeApp() {
    await loadDashboard();
    await loadInventory();
}

document.addEventListener("DOMContentLoaded", initializeApp);
