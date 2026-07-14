import { generateText, isStepCount, jsonSchema, tool } from "ai";
import * as fs from "fs";
import * as path from "path";
import type { Page } from "playwright";
import { model } from "./_internal/setup";
import { createSession } from "./session";

export type PatientData = {
	firstName: string;
	lastName: string;
	dateOfBirth: string;
	medicalId: string;
	gender: string;
	bloodType: string;
	allergies: string;
	medications: string;
	emergencyContact: string;
	emergencyPhone: string;
};

type OpenSectionArgs = {
	section: "Personal Information" | "Medical Information" | "Emergency Contact";
};

type FillPersonalInfoArgs = Pick<
	PatientData,
	"firstName" | "lastName" | "dateOfBirth" | "medicalId"
>;

type FillMedicalInfoArgs = Pick<
	PatientData,
	"gender" | "bloodType" | "allergies" | "medications"
>;

type FillEmergencyContactArgs = Pick<
	PatientData,
	"emergencyContact" | "emergencyPhone"
>;

// Wraps a tool's Playwright logic: if it throws, saves a screenshot of the page
// at the moment of failure before rethrowing, so the error is still visible to
// the LLM (and to us, via the console log + saved file) instead of being silently lost.
async function withFailureScreenshot<T>(page: Page, toolName: string, fn: () => Promise<T>): Promise<T> {
	try {
		return await fn();
	} catch (error) {
		const screenshotsDir = path.join(__dirname, "..", "screenshots");
		if (!fs.existsSync(screenshotsDir)) {
			fs.mkdirSync(screenshotsDir, { recursive: true });
		}
		const screenshotPath = path.join(screenshotsDir, `failure-${toolName}-${Date.now()}.png`);
		try {
			await page.screenshot({ path: screenshotPath, fullPage: true });
			console.error(`Tool "${toolName}" failed. Screenshot saved to: ${screenshotPath}`);
		} catch (screenshotError) {
			console.error(`Tool "${toolName}" failed, and screenshot capture also failed:`, screenshotError);
		}
		throw error; 
	}
}

function buildTools(page: Page) {
	const openSection = tool({
		description:
			"Opens (expands) one of the form's accordion sections by clicking its header. Only one section can be open at a time; opening a new section closes whichever one was open before.",
		inputSchema: jsonSchema<OpenSectionArgs>({
			type: "object",
			properties: {
				section: {
					type: "string",
					enum: ["Personal Information", "Medical Information", "Emergency Contact"],
					description: "The exact section header text to click",
				},
			},
			required: ["section"],
		}),
		execute: async ({ section }) =>
			withFailureScreenshot(page, "openSection", async () => {
				await page.click(`button:has-text("${section}")`);
				return { status: "opened", section };
			}),
	});

	const fillPersonalInfo = tool({
		description:
			"Fills the First Name, Last Name, Date of Birth, and Medical ID fields. The Personal Information section must be open first.",
		inputSchema: jsonSchema<FillPersonalInfoArgs>({
			type: "object",
			properties: {
				firstName: { type: "string", description: "Patient's first name" },
				lastName: { type: "string", description: "Patient's last name" },
				dateOfBirth: { type: "string", description: "YYYY-MM-DD" },
				medicalId: { type: "string", description: "Patient's medical ID number" },
			},
			required: ["firstName", "lastName", "dateOfBirth", "medicalId"],
		}),
		execute: async ({ firstName, lastName, dateOfBirth, medicalId }) =>
			withFailureScreenshot(page, "fillPersonalInfo", async () => {
				await page.fill("#firstNameWrong", firstName);
				await page.fill("#lastName", lastName);
				await page.fill("#dateOfBirth", dateOfBirth);
				await page.fill("#medicalId", medicalId);
				return { status: "filled", firstName, lastName, dateOfBirth, medicalId };
			}),
	});

	const fillMedicalInfo = tool({
		description:
			"Selects Gender and Blood Type dropdowns, and fills Allergies and Medications. The Medical Information section must be open first.",
		inputSchema: jsonSchema<FillMedicalInfoArgs>({
			type: "object",
			properties: {
				gender: {
					type: "string",
					enum: ["male", "female", "other", "prefer-not-to-say"],
					description: "Patient's gender",
				},
				bloodType: {
					type: "string",
					enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
					description: "Patient's blood type",
				},
				allergies: { type: "string", description: "Known allergies, or 'None'" },
				medications: { type: "string", description: "Current medications, or 'None'" },
			},
			required: ["gender", "bloodType", "allergies", "medications"],
		}),
		execute: async ({ gender, bloodType, allergies, medications }) =>
			withFailureScreenshot(page, "fillMedicalInfo", async () => {
				await page.locator("#gender").scrollIntoViewIfNeeded();
				await page.selectOption("#gender", gender);
				await page.selectOption("#bloodType", bloodType);
				await page.fill("#allergies", allergies);
				await page.fill("#medications", medications);
				return { status: "filled", gender, bloodType, allergies, medications };
			}),
	});

	const fillEmergencyContact = tool({
		description:
			"Fills the Emergency Contact name and phone number. The Emergency Contact section must be open first.",
		inputSchema: jsonSchema<FillEmergencyContactArgs>({
			type: "object",
			properties: {
				emergencyContact: { type: "string", description: "Emergency contact's full name" },
				emergencyPhone: { type: "string", description: "Emergency contact's phone number" },
			},
			required: ["emergencyContact", "emergencyPhone"],
		}),
		execute: async ({ emergencyContact, emergencyPhone }) =>
			withFailureScreenshot(page, "fillEmergencyContact", async () => {
				await page.locator("#emergencyContact").scrollIntoViewIfNeeded();
				await page.fill("#emergencyContact", emergencyContact);
				await page.fill("#emergencyPhone", emergencyPhone);
				return { status: "filled", emergencyContact, emergencyPhone };
			}),
	});

	const submitForm = tool({
		description: "Clicks the Submit button. Call this only after all three sections are filled.",
		inputSchema: jsonSchema<{}>({ type: "object", properties: {} }),
		execute: async () =>
			withFailureScreenshot(page, "submitForm", async () => {
				await page.click('button[type="submit"]');
				return { status: "submitted" };
			}),
	});

	return { openSection, fillPersonalInfo, fillMedicalInfo, fillEmergencyContact, submitForm };
}

export async function main(patient: PatientData) {
	const { page, browser } = await createSession("https://magical-medical-form.netlify.app/");
	const tools = buildTools(page);

	console.log("Running agent...");

	try {
		const response = await generateText({
			model,
			tools,
			stopWhen: isStepCount(10),
			prompt: `You are filling out a medical intake form, one accordion section at a time. Follow this exact procedure:
1. Fill the Personal Information section (it's already open) using fillPersonalInfo.
2. Call openSection with "Medical Information", then call fillMedicalInfo.
3. Call openSection with "Emergency Contact", then call fillEmergencyContact.
4. Call submitForm.
If any tool call returns an error, stop immediately and do not call submitForm.

Use this patient data:
First Name: ${patient.firstName}
Last Name: ${patient.lastName}
Date of Birth: ${patient.dateOfBirth}
Medical ID: ${patient.medicalId}
Gender: ${patient.gender}
Blood Type: ${patient.bloodType}
Allergies: ${patient.allergies}
Medications: ${patient.medications}
Emergency Contact Name: ${patient.emergencyContact}
Emergency Contact Phone: ${patient.emergencyPhone}`,
		});

		console.log(response.text || "Form fully submitted via tool calls.");
	} catch (error) {
		// just to catch errors
		const screenshotsDir = path.join(__dirname, "..", "screenshots");
		if (!fs.existsSync(screenshotsDir)) {
			fs.mkdirSync(screenshotsDir, { recursive: true });
		}
		const screenshotPath = path.join(screenshotsDir, `failure-main-${Date.now()}.png`);
		await page.screenshot({ path: screenshotPath, fullPage: true });
		console.error(`Agent failed. Screenshot saved to: ${screenshotPath}`);

		throw error;
	} finally {
		await browser.close();
	}
}