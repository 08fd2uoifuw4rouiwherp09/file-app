/** Phases of the mutual authentication / SAS verification protocol */
export type AuthPhase =
  | "idle"
  | "committed"
  | "revealed"
  | "compare"
  | "success"
  | "verified";

export interface AuthCommitMessage {
  type: "auth-commit";
  hash: string;
}

export interface AuthRevealMessage {
  type: "auth-reveal";
  nonce: string;
}

export interface AuthConfirmMessage {
  type: "auth-confirm";
}

export interface AuthRejectMessage {
  type: "auth-reject";
}
