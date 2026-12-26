#include "httplib.h"
#include <iostream>
#include <fstream>
#include <sstream>
#include <vector>
#include <string>
#include <iomanip>
#include <cmath>
#include <ctime>

using namespace std;
using namespace httplib;

// FareLog - C++ backend
// Sample fares and routes are for demonstration only.
// Replace them with verified, current local fare data before real use.

struct FareRate {
    string vehicle;
    double baseFare;
    double includedKm;
    double additionalFare;
};

struct Trip {
    string date;
    string origin;
    string destination;
    string vehicle;
    string passengerType;
    double distance;
    double estimatedFare;
    double actualFare;
};

struct Route {
    string origin;
    string destination;
    string vehicle;
    string instruction;
};

vector<FareRate> fareRates = {
    {"Jeepney", 13.00, 4.0, 1.80},
    {"Bus", 15.00, 5.0, 2.00},
    {"Tricycle", 20.00, 1.0, 5.00}
};

vector<Route> routes = {
    {"Town Proper", "Bus Terminal", "Tricycle", "Take a tricycle to the bus terminal."},
    {"Bus Terminal", "City Center", "Bus", "Take a bus going to the city center."},
    {"Town Proper", "City Center", "Jeepney", "Ride a jeepney going to the city center."}
};

const string TRIPS_FILE = "../data/trips.csv";
const string ALERTS_FILE = "../data/alerts.txt";

string jsonEscape(const string& value) {
    string out;
    for (char c : value) {
        if (c == '"') out += "\\\"";
        else if (c == '\\') out += "\\\\";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else out += c;
    }
    return out;
}

string todayDate() {
    time_t now = time(nullptr);
    tm* local = localtime(&now);
    char buffer[20];
    strftime(buffer, sizeof(buffer), "%Y-%m-%d", local);
    return buffer;
}

double calculateFare(double distance, const FareRate& rate,
                     const string& passengerType) {
    double fare = rate.baseFare;

    if (distance > rate.includedKm) {
        double extraKm = ceil(distance - rate.includedKm);
        fare += extraKm * rate.additionalFare;
    }

    // Illustrative discount only. Confirm applicable legal fare rules.
    if (passengerType == "Student" ||
        passengerType == "Senior Citizen" ||
        passengerType == "PWD") {
        fare *= 0.80;
    }

    return round(fare * 100.0) / 100.0;
}

void ensureDataFiles() {
    ofstream trips(TRIPS_FILE, ios::app);
    trips.close();

    ifstream check(ALERTS_FILE);
    if (!check.good()) {
        ofstream alerts(ALERTS_FILE);
        alerts << "Please check official announcements for fare changes.\n";
        alerts << "Check local transportation schedules before traveling.\n";
        alerts << "Follow verified advisories about road closures and route changes.\n";
    }
}

string tripsAsJson() {
    ifstream file(TRIPS_FILE);
    string line, result = "[";
    bool first = true;

    while (getline(file, line)) {
        stringstream ss(line);
        vector<string> fields;
        string part;
        while (getline(ss, part, ',')) fields.push_back(part);

        if (fields.size() < 8) continue;

        try {
            if (!first) result += ",";
            first = false;
            result += "{\"date\":\"" + jsonEscape(fields[0]) +
                      "\",\"origin\":\"" + jsonEscape(fields[1]) +
                      "\",\"destination\":\"" + jsonEscape(fields[2]) +
                      "\",\"vehicle\":\"" + jsonEscape(fields[3]) +
                      "\",\"passenger\":\"" + jsonEscape(fields[4]) +
                      "\",\"distance\":" + fields[5] +
                      ",\"estimated\":" + fields[6] +
                      ",\"actual\":" + fields[7] + "}";
        } catch (...) {
            continue;
        }
    }

    result += "]";
    return result;
}

string alertsAsJson() {
    ifstream file(ALERTS_FILE);
    string line, result = "[";
    bool first = true;

    while (getline(file, line)) {
        if (line.empty()) continue;
        if (!first) result += ",";
        first = false;
        result += "\"" + jsonEscape(line) + "\"";
    }

    result += "]";
    return result;
}

int main() {
    ensureDataFiles();

    Server server;

    // Serve the website files from the frontend folder.
    server.set_mount_point("/", "../frontend");

    server.Get("/api/fares", [](const Request&, Response& res) {
        string json = "[";
        for (size_t i = 0; i < fareRates.size(); ++i) {
            if (i) json += ",";
            json += "{\"vehicle\":\"" + jsonEscape(fareRates[i].vehicle) +
                    "\",\"baseFare\":" + to_string(fareRates[i].baseFare) +
                    ",\"includedKm\":" + to_string(fareRates[i].includedKm) +
                    ",\"additionalFare\":" + to_string(fareRates[i].additionalFare) + "}";
        }
        json += "]";
        res.set_content(json, "application/json");
    });

    server.Post("/api/calculate", [](const Request& req, Response& res) {
        if (!req.has_param("distance") || !req.has_param("vehicle") ||
            !req.has_param("passenger")) {
            res.status = 400;
            res.set_content("{\"error\":\"Missing required information.\"}", "application/json");
            return;
        }

        double distance;
        try {
            distance = stod(req.get_param_value("distance"));
        } catch (...) {
            res.status = 400;
            res.set_content("{\"error\":\"Invalid distance.\"}", "application/json");
            return;
        }

        if (distance <= 0 || distance > 1000) {
            res.status = 400;
            res.set_content("{\"error\":\"Enter a distance greater than 0 and no more than 1000 km.\"}", "application/json");
            return;
        }

        string vehicle = req.get_param_value("vehicle");
        string passenger = req.get_param_value("passenger");
        int index = -1;

        for (size_t i = 0; i < fareRates.size(); ++i) {
            if (fareRates[i].vehicle == vehicle) index = static_cast<int>(i);
        }

        if (index < 0) {
            res.status = 400;
            res.set_content("{\"error\":\"Unknown transportation type.\"}", "application/json");
            return;
        }

        double fare = calculateFare(distance, fareRates[index], passenger);
        ostringstream output;
        output << fixed << setprecision(2)
               << "{\"vehicle\":\"" << jsonEscape(vehicle)
               << "\",\"distance\":" << distance
               << ",\"passenger\":\"" << jsonEscape(passenger)
               << "\",\"estimatedFare\":" << fare << "}";
        res.set_content(output.str(), "application/json");
    });

    server.Get("/api/routes", [](const Request&, Response& res) {
        string json = "[";
        for (size_t i = 0; i < routes.size(); ++i) {
            if (i) json += ",";
            json += "{\"origin\":\"" + jsonEscape(routes[i].origin) +
                    "\",\"destination\":\"" + jsonEscape(routes[i].destination) +
                    "\",\"vehicle\":\"" + jsonEscape(routes[i].vehicle) +
                    "\",\"instruction\":\"" + jsonEscape(routes[i].instruction) + "\"}";
        }
        json += "]";
        res.set_content(json, "application/json");
    });

    server.Get("/api/trips", [](const Request&, Response& res) {
        res.set_content(tripsAsJson(), "application/json");
    });

    server.Post("/api/trips", [](const Request& req, Response& res) {
        const vector<string> required = {
            "origin", "destination", "vehicle", "passenger",
            "distance", "estimated", "actual"
        };

        for (const auto& key : required) {
            if (!req.has_param(key)) {
                res.status = 400;
                res.set_content("{\"error\":\"Missing trip information.\"}", "application/json");
                return;
            }
        }

        string origin = req.get_param_value("origin");
        string destination = req.get_param_value("destination");
        string vehicle = req.get_param_value("vehicle");
        string passenger = req.get_param_value("passenger");

        // Keep CSV records simple and safe.
        if (origin.find_first_of(",\r\n") != string::npos ||
            destination.find_first_of(",\r\n") != string::npos) {
            res.status = 400;
            res.set_content("{\"error\":\"Please do not use commas in location names.\"}", "application/json");
            return;
        }

        double distance, estimated, actual;
        try {
            distance = stod(req.get_param_value("distance"));
            estimated = stod(req.get_param_value("estimated"));
            actual = stod(req.get_param_value("actual"));
        } catch (...) {
            res.status = 400;
            res.set_content("{\"error\":\"Invalid fare or distance amount.\"}", "application/json");
            return;
        }

        if (distance <= 0 || estimated < 0 || actual < 0) {
            res.status = 400;
            res.set_content("{\"error\":\"Amounts must be zero or positive, and distance must be greater than zero.\"}", "application/json");
            return;
        }

        ofstream file(TRIPS_FILE, ios::app);
        if (!file) {
            res.status = 500;
            res.set_content("{\"error\":\"Could not save trip. Check the data folder.\"}", "application/json");
            return;
        }

        file << todayDate() << "," << origin << "," << destination << ","
             << vehicle << "," << passenger << ","
             << distance << "," << estimated << "," << actual << "\n";

        res.set_content("{\"message\":\"Trip saved successfully.\"}", "application/json");
    });

    server.Get("/api/expenses", [](const Request&, Response& res) {
        ifstream file(TRIPS_FILE);
        string line;
        double estimatedTotal = 0, actualTotal = 0;
        int count = 0;

        while (getline(file, line)) {
            stringstream ss(line);
            vector<string> fields;
            string part;
            while (getline(ss, part, ',')) fields.push_back(part);
            if (fields.size() < 8) continue;

            try {
                estimatedTotal += stod(fields[6]);
                actualTotal += stod(fields[7]);
                count++;
            } catch (...) {}
        }

        ostringstream output;
        output << fixed << setprecision(2)
               << "{\"tripCount\":" << count
               << ",\"estimatedTotal\":" << estimatedTotal
               << ",\"actualTotal\":" << actualTotal << "}";
        res.set_content(output.str(), "application/json");
    });

    server.Get("/api/alerts", [](const Request&, Response& res) {
        res.set_content(alertsAsJson(), "application/json");
    });

    cout << "=====================================\n";
    cout << "          FARELOG IS RUNNING         \n";
    cout << " Open your browser at:               \n";
    cout << " http://localhost:8080               \n";
    cout << " Press CTRL+C to stop the server.    \n";
    cout << "=====================================\n";

    server.listen("127.0.0.1", 8080);
    return 0;
}
