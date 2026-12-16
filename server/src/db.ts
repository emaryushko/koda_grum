import { PrismaClient, Prisma } from '@prisma/client';

// Single shared PrismaClient instance for the whole process.
export const prisma = new PrismaClient();

// Full client and a transaction client, both usable by the service layer.
export type Db = PrismaClient;
export type TxClient = Prisma.TransactionClient;
export type QueryClient = Db | TxClient;