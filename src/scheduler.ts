// scheduler.ts — runs the agent automatically every 5 minutes (bonus point #4).
// Calls main() directly, independent of server.ts, so it works even if the API isn't running.
import "dotenv-defaults/config";
import cron from "node-cron";
import { main, PatientData } from "./main";

const examplePatient: PatientData = {
	firstName: "John",
	lastName: "Doe",
	dateOfBirth: "1990-01-01",
	medicalId: "91927885",
	gender: "male",
	bloodType: "O+",
	allergies: "None",
	medications: "None",
	emergencyContact: "Jane Doe",
	emergencyPhone: "555-123-4567",
};

console.log("Scheduler started. The agent will run every 5 minutes.");

cron.schedule("*/5 * * * *", async () => {
	console.log(`[${new Date().toISOString()}] Running scheduled agent...`);
	try {
		await main(examplePatient);
		console.log(`[${new Date().toISOString()}] Scheduled run completed successfully.`);
	} catch (error) {
		console.error(`[${new Date().toISOString()}] Scheduled run failed:`, error);
	}
});