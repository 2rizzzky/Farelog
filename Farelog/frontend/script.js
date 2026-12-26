const pages = ["dashboard", "calculator", "routes", "expenses", "history", "alerts"];

const titles = {
    dashboard: "Dashboard",
    calculator: "Fare Calculator",
    routes: "Find Transportation",
    expenses: "Expense Tracker",
    history: "Travel History",
    alerts: "Commuter Alerts"
};

document.getElementById("today").textContent =
    new Date().toLocaleDateString("en-PH", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric"
    });

async function api(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Request failed.");
    }

    return data;
}

function formBody(data) {
    return new URLSearchParams(data).toString();
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[char]));
}

function showPage(name) {
    if (!pages.includes(name)) return;

    pages.forEach(page => {
        document.getElementById(page).classList.toggle("active", page === name);
    });

    document.querySelectorAll(".nav-link").forEach(button => {
        button.classList.toggle("active", button.dataset.page === name);
    });

    document.getElementById("pageTitle").textContent = titles[name];

    if (name === "dashboard" || name === "expenses") loadExpenses();
    if (name === "history") loadHistory();
    if (name === "alerts") loadAlerts();
}

document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => showPage(button.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => showPage(button.dataset.go));
});


// Fare Calculator

document.getElementById("fareForm").addEventListener("submit", async event => {
    event.preventDefault();

    const resultBox = document.getElementById("fareResult");

    const values = {
        distance: document.getElementById("distance").value,
        vehicle: document.getElementById("vehicle").value,
        passenger: document.getElementById("passenger").value
    };

    try {
        const result = await api("/api/calculate", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: formBody(values)
        });

        resultBox.classList.remove("hidden");
        resultBox.innerHTML = `
            <span class="eyebrow">YOUR ESTIMATED FARE</span>
            <h3>₱${Number(result.estimatedFare).toFixed(2)}</h3>
            <p>${Number(result.distance).toFixed(1)} km · ${escapeHTML(result.vehicle)} · ${escapeHTML(result.passenger)}</p>
            <label>Actual fare paid (₱)
                <input id="actualFare" type="number" min="0" step="0.01" placeholder="Enter actual fare">
            </label>
            <button class="primary-btn" id="saveTrip" type="button">Save this trip</button>
            <p id="saveMessage"></p>
        `;

        document.getElementById("saveTrip").addEventListener("click", async () => {
            const actual = document.getElementById("actualFare").value;
            const message = document.getElementById("saveMessage");

            if (actual === "" || !Number.isFinite(Number(actual)) || Number(actual) < 0) {
                message.textContent = "Please enter a valid actual fare.";
                return;
            }

            const trip = {
                origin: document.getElementById("origin").value.trim(),
                destination: document.getElementById("destination").value.trim(),
                vehicle: result.vehicle,
                passenger: result.passenger,
                distance: result.distance,
                estimated: result.estimatedFare,
                actual: actual
            };

            if (!trip.origin || !trip.destination) {
                message.textContent = "Please enter both locations.";
                return;
            }

            try {
                await api("/api/trips", {
                    method: "POST",
                    headers: { "Content-Type": "application/x-www-form-urlencoded" },
                    body: formBody(trip)
                });

                message.textContent = "Trip saved successfully!";
                loadExpenses();
            } catch (error) {
                message.textContent = error.message;
            }
        });

    } catch (error) {
        resultBox.classList.remove("hidden");
        resultBox.textContent = error.message;
    }
});


// Find Transportation

document.getElementById("routeSearch").addEventListener("click", async () => {
    const origin = document.getElementById("routeOrigin").value.trim().toLowerCase();
    const destination = document.getElementById("routeDestination").value.trim().toLowerCase();
    const box = document.getElementById("routeResults");

    if (!origin || !destination) {
        box.textContent = "Please enter both locations.";
        return;
    }

    try {
        const routes = await api("/api/routes");

        const matches = routes.filter(route =>
            route.origin.toLowerCase() === origin &&
            route.destination.toLowerCase() === destination
        );

        if (matches.length === 0) {
            box.innerHTML = '<p class="muted">No matching route found.</p>';
            return;
        }

        box.innerHTML = matches.map(route => `
            <div class="route-card">
                <b>${escapeHTML(route.origin)} → ${escapeHTML(route.destination)}</b>
                <p>Suggested vehicle: ${escapeHTML(route.vehicle)}</p>
                <p>${escapeHTML(route.instruction)}</p>
            </div>
        `).join("");

    } catch (error) {
        box.textContent = error.message;
    }
});


// Travel History

async function loadHistory() {
    const body = document.getElementById("historyBody");

    try {
        const trips = await api("/api/trips");

        if (trips.length === 0) {
            body.innerHTML = '<tr><td colspan="6" class="empty">No trips recorded yet.</td></tr>';
            return;
        }

        body.innerHTML = trips.slice().reverse().map(trip => `
            <tr>
                <td>${escapeHTML(trip.date)}</td>
                <td>${escapeHTML(trip.origin)} → ${escapeHTML(trip.destination)}</td>
                <td>${escapeHTML(trip.vehicle)}</td>
                <td>${Number(trip.distance).toFixed(1)} km</td>
                <td>₱${Number(trip.estimated).toFixed(2)}</td>
                <td>₱${Number(trip.actual).toFixed(2)}</td>
            </tr>
        `).join("");

    } catch (error) {
        body.innerHTML = `<tr><td colspan="6">${escapeHTML(error.message)}</td></tr>`;
    }
}

document.getElementById("refreshHistory").addEventListener("click", loadHistory);


// Expense Tracker

async function loadExpenses() {
    try {
        const data = await api("/api/expenses");
        const money = amount => "₱" + Number(amount).toFixed(2);

        document.getElementById("dashActual").textContent = money(data.actualTotal);
        document.getElementById("expenseActual").textContent = money(data.actualTotal);

        document.getElementById("dashEstimated").textContent = money(data.estimatedTotal);
        document.getElementById("expenseEstimated").textContent = money(data.estimatedTotal);

        document.getElementById("dashTrips").textContent = data.tripCount;
        document.getElementById("expenseTrips").textContent = data.tripCount;

        const difference = data.actualTotal - data.estimatedTotal;
        const comparison = difference > 0 ? "above" : difference < 0 ? "below" : "equal to";

        document.getElementById("expenseDifference").textContent =
            `Actual spending is ${money(Math.abs(difference))} ${comparison} the estimated total.`;

    } catch (error) {
        console.error(error);
    }
}


// Commuter Alerts

async function loadAlerts() {
    const box = document.getElementById("alertsList");

    try {
        const alerts = await api("/api/alerts");

        if (alerts.length === 0) {
            box.innerHTML = '<p class="muted">No announcements available.</p>';
            return;
        }

        box.innerHTML = alerts.map((alert, index) => `
            <article class="alert-card">
                <span class="alert-symbol">!</span>
                <div>
                    <b>Commuter reminder ${index + 1}</b>
                    <p>${escapeHTML(alert)}</p>
                </div>
            </article>
        `).join("");

    } catch (error) {
        box.textContent = error.message;
    }
}

loadExpenses();