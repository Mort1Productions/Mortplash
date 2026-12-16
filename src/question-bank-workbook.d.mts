import type {BankRecord} from './question-bank-model';
export const sheets:string[];
export const headers:string[];
export function sheetFor(record:BankRecord):string;
export function recordCells(record:BankRecord):string[];
export function cellsRecord(cells:string[],sheet:string):BankRecord;
export function buildWorkbook(records:BankRecord[]):Uint8Array<ArrayBuffer>;
export function readWorkbook(bytes:Uint8Array):Promise<BankRecord[]>;
