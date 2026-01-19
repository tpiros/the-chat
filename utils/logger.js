import chalk from 'chalk';

class Logger {
  constructor() {
    this.verboseMode = false;
  }

  setVerbose(enabled) {
    this.verboseMode = enabled;
  }

  verbose(...args) {
    if (this.verboseMode) {
      console.log(...args);
    }
  }

  info(...args) {
    console.log(...args);
  }

  log(...args) {
    console.log(...args);
  }

  error(...args) {
    console.error(...args);
  }
}

export const logger = new Logger();
