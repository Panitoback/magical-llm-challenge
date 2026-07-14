import { generateText, jsonSchema, tool } from "ai";
import { model } from "./_internal/setup";
import { createSession } from "./session";

// I added type fillformarts bcs was getting some error on the execute line since I didnt specified the types properly
type FillFormArgs = {
	firstName: string;
	lastName: string;
	dateOfBirth: string;
	medicalId: string;
};

export async function main(patient: FillFormArgs) {
	const page = await createSession("https://magical-medical-form.netlify.app/");

	const fillForm = tool({
		description:
			"Fills out the medical intake form's Personal Information section and submits it.",
		parameters: jsonSchema<FillFormArgs>({
			type: "object",
			properties: {
				firstName: { type: "string", description: "Patient's first name" },
				lastName: { type: "string", description: "Patient's last name" },
				dateOfBirth: { type: "string", description: "Patient's date of birth in YYYY-MM-DD format",},
				medicalId: { type: "string", description: "Patient's medical ID number" },
			},
			required: ["firstName", "lastName", "dateOfBirth", "medicalId"],
		}),

		execute: async ({ firstName, lastName, dateOfBirth, medicalId }) => {
			await page.fill("#firstName", firstName);
			await page.fill("#lastName", lastName);
			await page.fill("#dateOfBirth", dateOfBirth);
			await page.fill("#medicalId", medicalId);

			await page.click('button[type="submit"]');

			return { status: "submitted", firstName, lastName, dateOfBirth, medicalId };
		},
	});

	console.log("Running agent...");

	const response = await generateText({
		model,
		tools: { fillForm },
		toolChoice: "required",
		prompt: `You are filling out a medical intake form. Call the fillForm tool with these exact values:
            First Name: ${patient.firstName}
            Last Name: ${patient.lastName}
            Date of Birth: ${patient.dateOfBirth}
            Medical ID: ${patient.medicalId}`,
      });

	console.log(response.text || "Form submitted via tool call.");
}