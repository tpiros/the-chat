import chalk from 'chalk';

export class StatisticsDisplay {
  /**
   * Display memory statistics
   */
  show(shortTermStats, longTermStats) {
    // Short-term memory stats
    console.log(chalk.bold.cyan('📝 Short-Term Memory (SQLite):'));
    console.log(chalk.dim(`├─ Active Conversations: ${shortTermStats.conversations}`));
    console.log(chalk.dim(`├─ Total Messages: ${shortTermStats.messages}`));
    console.log(chalk.dim(`└─ Current Session: ${shortTermStats.currentMessages} messages`));
    console.log('');

    // Long-term memory stats
    console.log(chalk.bold.magenta('🧠 Long-Term Memory (Firestore):'));
    console.log(chalk.dim(`├─ Total Memories: ${longTermStats.totalMemories || 0}`));
    console.log(chalk.dim(`├─ Conversation Summaries: ${longTermStats.summaries || 0}`));
    console.log(chalk.dim(`├─ Critical Facts: ${longTermStats.criticalFacts || 0}`));

    if (longTermStats.categories && Object.keys(longTermStats.categories).length > 0) {
      console.log(chalk.dim(`└─ Categories:`));
      Object.entries(longTermStats.categories).forEach(([category, count]) => {
        console.log(chalk.dim(`   ├─ ${category}: ${count}`));
      });
    } else {
      console.log(chalk.dim(`└─ No categorized memories yet`));
    }
  }
}
