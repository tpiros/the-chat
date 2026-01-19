import chalk from 'chalk';

export class MemorySearchDisplay {
  /**
   * Display memory search results
   */
  show(context, query) {
    if (context.totalItems === 0) {
      console.log(chalk.dim('📭 No relevant memories found.'));
      return;
    }

    // Display summaries
    if (context.summaries && context.summaries.length > 0) {
      console.log(chalk.bold.blue('📚 Relevant Conversation Summaries:'));
      context.summaries.forEach((summary, index) => {
        console.log(
          `  ${chalk.bold.white(`${index + 1}.`)} ${chalk.blue(`Similarity: ${(summary.similarity || summary.score || 0).toFixed(2)}`)}`,
        );
        console.log(
          chalk.dim(
            `     📅 From conversation: ${summary.conversationId?.slice(0, 8) || 'Unknown'}`,
          ),
        );
        console.log(`     💬 ${summary.content}`);
        if (index < context.summaries.length - 1) console.log('');
      });
      console.log('');
    }

    // Display critical facts
    if (context.criticalFacts && context.criticalFacts.length > 0) {
      console.log(chalk.bold.green('🔍 Relevant Critical Facts:'));
      context.criticalFacts.forEach((fact, index) => {
        console.log(
          `  ${chalk.bold.white(`${index + 1}.`)} ${chalk.green(`[${fact.category}]`)} ${chalk.blue(`Score: ${(fact.similarity || fact.score || 0).toFixed(2)}`)}`,
        );
        console.log(
          chalk.dim(`     📅 From conversation: ${fact.conversationId?.slice(0, 8) || 'Unknown'}`),
        );
        console.log(`     💡 ${fact.content}`);
        if (index < context.criticalFacts.length - 1) console.log('');
      });
    }

    console.log('─'.repeat(60));
    console.log(chalk.dim(`Found ${context.totalItems} relevant memories`));
  }
}
