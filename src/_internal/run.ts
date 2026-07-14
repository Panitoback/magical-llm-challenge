import "dotenv-defaults/config";
import { main } from "../main";

(async () => {
  main({
    firstName: "John",
    lastName: "Doe",
    dateOfBirth: "1990-01-01",
    medicalId: "91927885",
  });
})();