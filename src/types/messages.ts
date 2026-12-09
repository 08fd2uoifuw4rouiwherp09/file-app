import type { FileMeta, ControlMessage } from "./transfer";
import type {
  AuthCommitMessage,
  AuthRevealMessage,
  AuthConfirmMessage,
  AuthRejectMessage,
} from "./authentication";

/** All possible data payloads received over the PeerJS DataConnection */
export type IncomingData =
  | FileMeta
  | ControlMessage
  | AuthCommitMessage
  | AuthRevealMessage
  | AuthConfirmMessage
  | AuthRejectMessage
  | ArrayBuffer
  | Uint8Array;
