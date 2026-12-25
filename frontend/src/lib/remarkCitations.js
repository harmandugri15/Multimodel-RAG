import { visit } from "unist-util-visit";

/**
 * Remark plugin that replaces `[n]` in text nodes only (never inside code/inlineCode)
 * and only when `n` exists in `knownIds`.
 */
export function remarkCitations(knownIds = new Set()) {
  return (tree) => {
    if (!knownIds || knownIds.size === 0) return;

    visit(tree, "text", (node, index, parent) => {
      if (!parent || index === undefined) return;
      if (parent.type === "code" || parent.type === "inlineCode") return;

      const value = node.value;
      const regex = /\[(\d+)\]/g;
      let lastIndex = 0;
      let match;
      const replacements = [];

      while ((match = regex.exec(value)) !== null) {
        const num = Number(match[1]);
        if (!knownIds.has(num)) continue;

        if (match.index > lastIndex) {
          replacements.push({ type: "text", value: value.slice(lastIndex, match.index) });
        }
        replacements.push({
          type: "citation",
          data: {
            hName: "citation-tab",
            hProperties: { "data-cit-id": String(num) },
          },
          children: [{ type: "text", value: String(num) }],
        });
        lastIndex = regex.lastIndex;
      }

      if (replacements.length > 0) {
        if (lastIndex < value.length) {
          replacements.push({ type: "text", value: value.slice(lastIndex) });
        }
        parent.children.splice(index, 1, ...replacements);
        return index + replacements.length;
      }
    });
  };
}
