/** State while a file is being received in chunks */
export interface ReceivingState {
  name: string | null;
  size: number;
  type: string;
  groupChunks: Blob[];
  currentGroup: ArrayBuffer[];
  currentGroupSize: number;
  received: number;
}

/** A fully received file ready for download */
export interface ReceivedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
}

/** Initial metadata message for an incoming file transfer */
export interface FileMeta {
  type: "meta";
  name: string;
  size: number;
  mime: string;
}

/** Control messages that end or abort a transfer */
export interface ControlMessage {
  type: "done" | "abort";
}
