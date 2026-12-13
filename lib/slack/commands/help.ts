import type { KnownBlock } from "@slack/types";

const HELP_BLOCKS: KnownBlock[] = [
  {
    type: "header",
    text: { type: "plain_text", text: "DevCollab for Slack", emoji: true },
  },
  {
    type: "section",
    text: {
      type: "mrkdwn",
      text: [
        "*Available commands*",
        "• `/devcollab` or `/devcollab help` — show this message",
        "• `/devcollab status` — project summaries from your linked workspace",
      ].join("\n"),
    },
  },
];

export function buildHelpResponse() {
  return {
    response_type: "ephemeral" as const,
    text: "DevCollab for Slack — help",
    blocks: HELP_BLOCKS,
  };
}
