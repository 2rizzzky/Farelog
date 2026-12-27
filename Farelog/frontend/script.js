const pages = ["dashboard", "calculator", "routes", "expenses", "history", "alerts"];
const titles = { dashboard: "Dashboard", calculator: "Fare Calculator", routes: "Find Transportation", expenses: "Expense Tracker", history: "Travel History", alerts: "Commuter Alerts" };

document.getElementById("today").textContent = new Date().toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

const LOCAL_ALERTS = [
  "Bring exact fare for faster boarding.",
  "Check traffic and weather conditions before traveling.",
  "Students, seniors, and PWDs are entitled to a 20% fare discount. Bring a valid ID.",
  "Keep your belongings secure while commuting.",
  "Arrive at the terminal early during weekends and holidays."
];

function getTrips() {
  return JSON.parse(localStorage.getItem("farelog_trips") || "[]");
}

function saveTrips(trips) {
  localStorage.setItem("farelog_trips", JSON.stringify(trips));
}

function showPage(name) {
  if (!pages.includes(name)) return;
  pages.forEach(page => document.getElementById(page).classList.toggle("active", page === name));
  document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.page === name));
  document.getElementById("pageTitle").textContent = titles[name];
  if (name === "dashboard" || name === "expenses") loadExpenses();
  if (name === "history") loadHistory();
  if (name === "alerts") loadAlerts();
}

document.querySelectorAll("[data-page]").forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => showPage(button.dataset.go)));

document.getElementById("fareForm").addEventListener("submit", event => {
  event.preventDefault();
  const resultBox = document.getElementById("fareResult");
  const distance = Number(document.getElementById("distance").value);
  const vehicle = document.getElementById("vehicle").value;
  const passenger = document.getElementById("passenger").value;

  if (!distance || distance <= 0) {
    resultBox.classList.remove("hidden");
    resultBox.textContent = "Please enter a valid distance.";
    return;
  }

  const v = vehicle.toLowerCase();
  let base = 13, perKm = 1.8, baseKm = 4;
  if (v.includes("bus")) { base = 15; perKm = 2.65; baseKm = 5; }
  if (v.includes("tricycle")) { base = 20; perKm = 5; baseKm = 1; }
  if (v.includes("van") || v.includes("uv")) { base = 30; perKm = 2.5; baseKm = 5; }
  if (v.includes("train") || v.includes("mrt") || v.includes("lrt")) { base = 13; perKm = 1; baseKm = 4; }
  if (v.includes("ferry") || v.includes("boat")) { base = 100; perKm = 5; baseKm = 10; }

  let fare = base + Math.max(0, distance - baseKm) * perKm;
  const p = passenger.toLowerCase();
  if (p.includes("student") || p.includes("senior") || p.includes("pwd")) fare *= 0.8;

  const result = { estimatedFare: fare, distance, vehicle, passenger };

  resultBox.classList.remove("hidden");
  resultBox.innerHTML = `
    <span class="eyebrow">YOUR ESTIMATED FARE</span>
    <h3>₱${result.estimatedFare.toFixed(2)}</h3>
    <p>${result.distance.toFixed(1)} km · ${escapeHTML(result.vehicle)} · ${escapeHTML(result.passenger)}</p>
    <label>Actual fare paid (₱)
      <input id="actualFare" type="number" min="0" step="0.01" placeholder="Enter actual fare">
    </label>
    <button class="primary-btn" id="saveTrip" type="button">Save this trip</button>
    <p id="saveMessage"></p>
  `;

  document.getElementById("saveTrip").addEventListener("click", () => {
    const actual = document.getElementById("actualFare").value;
    const message = document.getElementById("saveMessage");
    if (actual === "" || !Number.isFinite(Number(actual)) || Number(actual) < 0) {
      message.textContent = "Please enter a valid actual fare.";
      return;
    }
    const trip = {
      date: new Date().toLocaleDateString("en-PH"),
      origin: document.getElementById("origin").value.trim(),
      destination: document.getElementById("destination").value.trim(),
      vehicle: result.vehicle,
      passenger: result.passenger,
      distance: result.distance,
      estimated: result.estimatedFare,
      actual: Number(actual)
    };
    if (!trip.origin || !trip.destination) {
      message.textContent = "Please enter both locations.";
      return;
    }
    const trips = getTrips();
    trips.push(trip);
    saveTrips(trips);
    message.textContent = "Trip saved successfully!";
    loadExpenses();
  });
});

document.getElementById("routeSearch").addEventListener("click", () => {
  const origin = document.getElementById("routeOrigin").value.trim();
  const destination = document.getElementById("routeDestination").value.trim();
  const box = document.getElementById("routeResults");

  if (!origin || !destination) {
    box.textContent = "Please enter both locations.";
    return;
  }

  if (origin.toLowerCase() === destination.toLowerCase()) {
    box.innerHTML = '<p class="muted">Origin and destination cannot be the same.</p>';
    return;
  }

  box.innerHTML = `
    <div class="route-card">
      <b>${escapeHTML(origin)} → ${escapeHTML(destination)}</b>
      <p>Suggested vehicle: Bus / Jeepney / Van / Tricycle</p>
      <p>Go to the nearest terminal or loading area in ${escapeHTML(origin)} and ride a vehicle bound for ${escapeHTML(destination)}. Ask the driver or conductor to confirm the route and drop-off point before boarding.</p>
    </div>
  `;
});

function loadHistory() {
  const body = document.getElementById("historyBody");
  const trips = getTrips();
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
}

document.getElementById("refreshHistory").addEventListener("click", loadHistory);

function loadExpenses() {
  const trips = getTrips();
  const actualTotal = trips.reduce((sum, trip) => sum + Number(trip.actual), 0);
  const estimatedTotal = trips.reduce((sum, trip) => sum + Number(trip.estimated), 0);
  const money = amount => "₱" + Number(amount).toFixed(2);

  document.getElementById("dashActual").textContent = money(actualTotal);
  document.getElementById("expenseActual").textContent = money(actualTotal);
  document.getElementById("dashEstimated").textContent = money(estimatedTotal);
  document.getElementById("expenseEstimated").textContent = money(estimatedTotal);
  document.getElementById("dashTrips").textContent = trips.length;
  document.getElementById("expenseTrips").textContent = trips.length;

  const difference = actualTotal - estimatedTotal;
  const comparison = difference > 0 ? "above" : difference < 0 ? "below" : "equal to";
  document.getElementById("expenseDifference").textContent = `Actual spending is ${money(Math.abs(difference))} ${comparison} the estimated total.`;
}

function loadAlerts() {
  const box = document.getElementById("alertsList");
  box.innerHTML = LOCAL_ALERTS.map((alert, index) => `
    <article class="alert-card">
      <span class="alert-symbol">!</span>
      <div>
        <b>Commuter reminder ${index + 1}</b>
        <p>${escapeHTML(alert)}</p>
      </div>
    </article>
  `).join("");
}

loadExpenses();
