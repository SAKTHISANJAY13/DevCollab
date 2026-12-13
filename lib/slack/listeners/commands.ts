import type { App } from "@slack/bolt";

import { buildHelpResponse } from "@/lib/slack/commands/help";
import { buildStatusResponse } from "@/lib/slack/commands/status";

export function registerCommandListeners(app: App) {
  app.command("/devcollab", async ({ command, ack, respond }) => {
    await ack();

    const subcommand = command.text.trim().split(/\s+/)[0]?.toLowerCase() || "help";

    try {
      if (subcommand === "status") {
        await respond(await buildStatusResponse());
        return;
      }

      await respond(buildHelpResponse());
    } catch (error) {
      console.error("Slack command failed:", error);
      await respond({
        response_type: "ephemeral",
        text: "DevCollab couldn't complete that command. Please try again.",
      });
    }
  });
}
