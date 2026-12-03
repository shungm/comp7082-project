<p align="center">
  <img width="280" alt="CommonCents Logo" src="https://github.com/user-attachments/assets/6c95c306-3c61-49af-9cfa-26b25f81de15" />
</p>

## Overview

CommonCents combines personal monthly budget tracking with shared group expense management in a single mobile app. Users can record personal expenses, scan and save receipt photos, split shared group bills equally, by percentage, or by custom amounts, and automatically simplify group debts.

---

## Features

- **Group Dashboard & Debt Simplification**: Create shared expense groups, manage members, split expenses (Equal, Percentage, Custom, or Split Later), minimize group transactions (`simplifyDebts`), and record full or per-expense settlements.
- **Personal Budgeting Dashboard**: Track monthly spending against a customizable CAD budget with visual progress indicators, category breakdowns, and keyword/scope filters.
- **Receipt Scanning & Photo Storage**: Capture receipt photos via camera, extract merchant name, total amount, and category via OCR.space (`receiptParser`), remember custom merchant categories, and store receipt images locally.
- **Expense Editing & Multi-Account Support**: Edit or delete existing personal and group expenses, reorder group dashboards, and switch between user accounts.

---

## Prerequisites

- **Node.js** (v20+ or v22.13+ LTS) and **npm**
- **Expo Go** app on an iOS or Android device (or an iOS Simulator / Android Emulator)
- *(Optional)* A free **OCR.space** API key for live receipt text scanning

---

## Setup & Usage Instructions

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/shungm/comp7082-project.git
```
```
cd comp7082-project/common-cents
```
```
npm install
```

### 2. Configure OCR *(Optional)*
1. Sign up for a free API key at [OCR.space](https://ocr.space/ocrapi/freekey).
2. Open `common-cents/src/components/useReceiptScanner.ts` and insert your key into `OCR_API_KEY = ''` *(do not commit secrets)*.

> **Note:** All manual expense entry, photo attachment, group splitting, and budget features run offline without an API key.

### 3. Start the Application
```bash
npx expo start -c
```
Or use tunnel mode on restricted networks (such as BCIT campus Wi-Fi):
```bash
npx expo start -c --tunnel
```
Scan the QR code with **Expo Go** on your phone (or press `a` for Android Emulator / `i` for iOS Simulator).

---

## Running Automated Tests

All unit and end-to-end functional tests are located in `common-cents/__tests__/` (`splitAlgorithm.test.ts`, `receiptParser.test.ts`, and `expenseWorkflow.test.ts`).

From inside `common-cents/`:
```bash
npm test
```

---

## Tech Stack

- **Frontend:** React Native (`0.88.1`), Expo SDK (`58`), TypeScript (`6.0`)
- **Local Database & Storage:** `expo-sqlite` (`commoncents_v4.db`), `expo-file-system`
- **Backend / OCR:** OCR.space REST API
- **Testing & CI/CD:** Jest (`jest-expo`), GitHub Actions (`.github/workflows/ci.yml`)
- **Tools:** Git, GitHub, VS Code

---

## Team Authors

- Dael Oh
- Leo Li (ChengYang Li)
- Stan Hung

