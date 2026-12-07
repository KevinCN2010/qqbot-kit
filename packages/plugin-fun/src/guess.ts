export interface GuessState {
  target: number;
  attempts: number;
  createdAt: number;
}

export type GuessResult = "low" | "high" | "correct";

export function evaluateGuess(target: number, guess: number): GuessResult {
  if (guess === target) return "correct";
  return guess < target ? "low" : "high";
}
