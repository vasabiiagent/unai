import {createModelManager} from "./model.mjs";

const files = process.argv.slice(2);
if (files.length !== 2) {
  console.error("Usage: npm run model:import -- /path/to/llama-b8157.tar.gz /path/to/model.gguf");
  process.exitCode = 1;
} else {
  try {
    await createModelManager().importFiles(files);
    console.log("Verified runtime and weights saved to the UNAI model cache.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
