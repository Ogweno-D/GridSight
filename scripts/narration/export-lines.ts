// Prints the walkthrough's spoken lines as JSON for generate.py: `npx vite-node scripts/narration/export-lines.ts`.
import { VOICE_LINES } from '../../src/simulation/audio/voiceover'
process.stdout.write(JSON.stringify(VOICE_LINES, null, 2) + '\n')
