// Remotion project config. The entry point registers the compositions; everything
// else (scene timing) is computed at runtime from the narration manifest.
import { Config } from '@remotion/cli/config'

Config.setEntryPoint('./src/index.ts')
Config.setVideoImageFormat('jpeg')
Config.setOverwriteOutput(true)
