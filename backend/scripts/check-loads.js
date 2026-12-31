/**
 * Runs after every build: loads the compiled API. A mistake that would stop the API from
 * starting fails the build here, so the version already live keeps working.
 */
require('../dist/app-factory');
console.log('API loads');
process.exit(0);
