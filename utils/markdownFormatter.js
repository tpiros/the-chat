import chalk from 'chalk';

export class MarkdownFormatter {
  /**
   * Parse markdown-like formatting and apply chalk colors
   */
  format(text) {
    let formatted = text;

    // Process in specific order to avoid conflicts

    // Headers first
    formatted = formatted.replace(/^### (.+)$/gm, chalk.cyan.bold('### $1'));
    formatted = formatted.replace(/^## (.+)$/gm, chalk.blue.bold('## $1'));
    formatted = formatted.replace(/^# (.+)$/gm, chalk.magenta.bold('# $1'));

    // Code blocks first (to protect them)
    formatted = formatted.replace(/```([^`]+?)```/gs, (match, code) => {
      const lines = code.trim().split('\n');
      const styledLines = lines.map((line) => chalk.gray.bgBlack(` ${line.padEnd(60)} `));
      return '\n' + styledLines.join('\n') + '\n';
    });

    // Inline code
    formatted = formatted.replace(/`([^`]+?)`/g, chalk.yellow.bgBlack(' $1 '));

    // Bold text FIRST - more specific pattern
    formatted = formatted.replace(/\*\*([^*\n]+?)\*\*/g, chalk.bold('$1'));

    // Strikethrough
    formatted = formatted.replace(/~~([^~]+?)~~/g, chalk.strikethrough('$1'));

    // Italic text AFTER bold - but NOT if preceded/followed by *
    formatted = formatted.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, chalk.italic('$1'));

    // Lists - be more specific about bullets to avoid false matches
    formatted = formatted.replace(/^(\s*)[-•] (.+)$/gm, '$1' + chalk.green('• $2'));
    formatted = formatted.replace(/^\s*\* (.+)$/gm, chalk.green('• $1'));

    // Numbered lists
    formatted = formatted.replace(/^(\s*)(\d+)\. (.+)$/gm, (match, indent, number, item) => {
      return indent + chalk.blue(`${number}.`) + chalk.white(` ${item}`);
    });

    // Links
    formatted = formatted.replace(/\[([^\]]+?)\]\([^)]+?\)/g, chalk.blue.underline('$1'));

    // Quotes
    formatted = formatted.replace(/^> (.+)$/gm, chalk.gray.italic('│ $1'));

    return formatted;
  }
}
