export type RpsHand = "rock" | "scissors" | "paper";
export type RpsResult = "win" | "lose" | "draw";

export const RPS_LABELS: Record<RpsHand, string> = {
  rock: "石头",
  scissors: "剪刀",
  paper: "布",
};

const ALIASES: Record<string, RpsHand> = {
  rock: "rock",
  r: "rock",
  "石头": "rock",
  "1": "rock",
  scissors: "scissors",
  s: "scissors",
  "剪刀": "scissors",
  "2": "scissors",
  paper: "paper",
  p: "paper",
  "布": "paper",
  "3": "paper",
};

export function parseRpsHand(input: string): RpsHand | undefined {
  return ALIASES[input.trim().toLowerCase()];
}

export function judgeRps(player: RpsHand, computer: RpsHand): RpsResult {
  if (player === computer) return "draw";
  const wins: Record<RpsHand, RpsHand> = {
    rock: "scissors",
    scissors: "paper",
    paper: "rock",
  };
  return wins[player] === computer ? "win" : "lose";
}
