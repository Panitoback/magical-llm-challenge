import "dotenv-defaults/config";
import express from "express";
import { main, PatientData } from "./main";

// Created this file to cover the "expose the workflow via an API call" bonus point.
// It's basically the same agent from main.ts, just triggered by an HTTP request
// (POST /run with the patient data as JSON) instead of running it directly via run.ts.

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

app.post("/run", async (req, res) => {
	const patient = req.body as Partial<PatientData>;

	const requiredFields: (keyof PatientData)[] = [
		"firstName",
		"lastName",
		"dateOfBirth",
		"medicalId",
		"gender",
		"bloodType",
		"allergies",
		"medications",
		"emergencyContact",
		"emergencyPhone",
	];

	const missing = requiredFields.filter((field) => !patient[field]);
	if (missing.length > 0) {
		return res.status(400).json({
			error: "Missing required fields",
			missing,
		});
	}

	try {
		await main(patient as PatientData);
		res.status(200).json({ status: "success" });
	} catch (error) {
		console.error("Agent run failed:", error);
		res.status(500).json({
			status: "error",
			message: error instanceof Error ? error.message : "Unknown error",
		});
	}
});

app.listen(PORT, () => {
	console.log(`Server listening on http://localhost:${PORT}`);
});