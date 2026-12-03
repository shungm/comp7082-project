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
cd common-cents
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
Scan the QR code with **Expo Go** on your phone.

---

## Running Automated Tests

All unit and end-to-end functional tests are located in `common-cents/__tests__/` (`splitAlgorithm.test.ts`, `receiptParser.test.ts`, and `expenseWorkflow.test.ts`).

From inside `common-cents/`:
```bash
npm test
```

---

## Known Limitations

- No receipt format standardization across vendors can sometimes cause inconsistencies when parsing data with OCR
- Lots of visual noise, poor lighting conditions or poor camera quality can result in OCR not working properly
- OCR currently only accounts for dollar based currency formats. Receipts using foreign currencies or alternate number formats may not be parsed correctly. For example, countries using comma instead of period as decimal separator (ie: 12,50 instead of 12.50)
- Receipt data extraction requires internet connection and a valid OCR.space API key
- Database is currently only stored locally and data is not synchronized across multiple devices

---

## Tech Stack

- **Frontend:** React Native (`0.88.1`), Expo SDK (`58`), TypeScript (`6.0`)
- **Local Database & Storage:** `expo-sqlite` (`commoncents_v4.db`), `expo-file-system`
- **Backend / OCR:** OCR.space REST API
- **Testing & CI/CD:** Jest (`jest-expo`), GitHub Actions (`.github/workflows/ci.yml`)
- **Tools:** Git, GitHub, VS Code

---

## Future Improvements

- **Security and Privacy:**
    - Use on-device OCR (ex: ML Kit) so receipt data never leave local devices
    - Hash user passwords or migrate to proper authentication service
- **Data synchronization:**
    - Use invitation links or QR codes to share group dashboard instead of making users manually enter usernames
    - Possibly store database on the cloud instead of local database
- **Receipt Scanning:**
    - Parse each line on a receipt for an itemized list instead of just extracting the merchant and total
    - Scan and extract date from receipt so user doesn't have to manually choose date
    - Support more receipt formats or currencies
      
---

## Team Responsibilities

* **daeloh:**
  - Led the app's UI design and frontend development, including the overall visual style, screen layouts, navigation, and reusable components across Home, Expenses, Personal Budget, and Groups.
  - Built swipeable personal and group dashboards with page indicators, persistent group ordering, and navigation back to the previous dashboard after expense entry (`HomeScreen.tsx`, `App.tsx`, `GroupsScreen.tsx`).
  - Built the combined expense list with search and filters, and designed the Personal Budget progress chart to reflect group expenses and settlement payments (`DetailsScreen.tsx`, `ExpenseRow.tsx`, `BudgetCard.tsx`).
  - Added the **Split Later** flow and refined the group settlement interface with expandable expense breakdowns, inline partial payments, and a History view for hidden entries (`AddExpenseScreen.tsx`, `GroupsScreen.tsx`).
  
* **LeoLi225:**
  - User authentication, registration, and multi-account switching workflows ('LoginScreen.tsx', 'App.tsx')
  - Group management and detail views, including group creation, adding/removing members, and group reordering (`GroupsScreen.tsx`)
  - Group expense splitting across Equal, Percentage, and Custom modes, plus pairwise balance tracking and manual Settle Up workflows (`AddExpenseScreen.tsx`, `GroupsScreen.tsx`)
  - Expense editing/redo workflows, interactive date dropdown selector, and navigation/UI refinements (`AddExpenseScreen.tsx`, `BottomNavbar.tsx`, `App.tsx`)
  
* **shungm:**
  - Receipt scanning pipeline: camera capture, image resizing and OCR.space API integration (`useReceiptScanner.ts`)
  - Receipt text parser for total amount detection, merchant or vendor name extraction and category prediction (`receiptParser.ts`)
  - Merchant category addition to database (`database.ts`)
  - Receipt photo storage and display by saving scanned receipt image and an icon for a receipt thumbnail with full-screen preview (`ReceiptIcon.tsx`)
  - General application bug fixes

---

## Code Review Summary and Decisions
* **Code Review Process:**
  - After every Sprint, we would walkthrough what each member implemented right before merging our branches to main. This was done either on Discord/voice chat or during our assigned lab period.
  - Demoing application to each other resulting in revealing edge-cases and feedback
  - Because code reviews were discussed in-person or via Discord, any feedback, edge-case checks and code adjustments were resolved directly in the code before merging rather than recorded through Git pull requests
  - When merging to main, any code conflicts were resolved together through code walkthroughs
  
* **Key changes:**
  - Pivoting from Firebase to a local database, and switching from Google ML Kit to OCR.space for streamlined development process due to time constraints.
  - Following mid-project code reviews, non-core features were pushed back so team could focus on features for our minimum viable product
    
---

## Team Authors

- Dael Oh
- Leo Li (ChengYang Li)
- Stan Hung

