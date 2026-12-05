// Only the Python pilot entry point loads this explicit network transport.
import { init } from './app.js';
import { submitPilotReport } from './submission-pilot.js';
init(submitPilotReport, true);
