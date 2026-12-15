/*
  Warnings:

  - Added the required column `encrypted_nonce` to the `auth_transactions` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "auth_transactions" ADD COLUMN     "encrypted_nonce" TEXT NOT NULL;
