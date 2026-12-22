// Run all node:test suites in one process. This also works in constrained
// environments where node --test cannot spawn its child runner.
import './deletion.test.mjs'
import './agent-closer.test.mjs'
import './client-smoke.test.mjs'
import './release.test.mjs'
