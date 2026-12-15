
import SwaggerParser from "@apidevtools/swagger-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const specPath = path.resolve(
  __dirname,
  "../../../docs/api/booking-platform-openapi.yaml",
);

try {
  const api = await SwaggerParser.validate(specPath);

  console.log("OpenAPI contract validation successful!");
  console.log(`Title: ${api.info.title}`);
  console.log(`Version: ${api.info.version}`);
  console.log(`Paths: ${Object.keys(api.paths).length}`);
  console.log("All references and schema definitions are valid.");
} catch (error) {
  console.error("OpenAPI contract validation failed:");
  console.error(error.message);
  process.exitCode = 1;
}
