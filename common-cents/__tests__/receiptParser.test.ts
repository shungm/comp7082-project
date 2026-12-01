import { describe, it, expect } from '@jest/globals';
import {
  parseAmount,
  findTotal,
  parseReceiptText,
} from '../src/components/receiptParser';

describe('receiptParser unit tests', () => {
  describe('parseAmount', () => {
    // Test parsing standard dollar amounts with currency symbol, plain decimals, and thousands commas
    it('parses standard dollar amounts and thousands separators', () => {
      expect(parseAmount('$23.45')).toBe(23.45);
      expect(parseAmount('1,234.56')).toBe(1234.56);
      expect(parseAmount('$12,345.00')).toBe(12345.0);
      expect(parseAmount('$0.99')).toBe(0.99);
    });

    // Test parsing negative amounts across all common thermal receipt formats
    it('parses negative amounts across thermal receipt formats', () => {
      expect(parseAmount('-5.00')).toBe(-5.0);
      expect(parseAmount('$-5.00')).toBe(-5.0);
      expect(parseAmount('5.00-')).toBe(-5.0);
      expect(parseAmount('(5.00)')).toBe(-5.0);
    });

    // Test rejecting integers without cents, incomplete decimals, or text to avoid bad calculations
    it('rejects malformed prices or non-price numbers', () => {
      expect(parseAmount('123')).toBeNull();
      expect(parseAmount('12.3')).toBeNull();
      expect(parseAmount('12.345')).toBeNull();
      expect(parseAmount('abc')).toBeNull();
      expect(parseAmount('')).toBeNull();
    });
  });

  describe('findTotal', () => {
    // Test selecting the true final total when item prices, subtotal, tax, and tender lines all appear
    it('identifies the final total when subtotal, tax, and tender lines exist', () => {
      const lines = [
        'SAVE-ON-FOODS #12',
        'MILK $5.49',
        'SUBTOTAL $5.49',
        'TOTAL $5.49',
        'CASH TENDERED $20.00',
      ];
      expect(findTotal(lines)).toBe(5.49);
    });

    // Test ignoring misleading phrases containing the word "total" such as savings and subtotals
    it('ignores subtotal, tax total, and savings lines that are not the final total', () => {
      const lines = [
        'TOTAL SAVINGS $2.00',
        'SUB TOTAL $10.00',
        'AMOUNT DUE $10.50',
      ];
      expect(findTotal(lines)).toBe(10.5);
    });

    // Test filtering out credit card details or bank card lines that look like totals
    it('ignores credit card and Visa/Mastercard balance lines', () => {
      const lines = [
        'TOTAL $15.00',
        'VISA **** 1234',
        'APPROVED $15.00',
        'BALANCE DUE $0.00'
      ];
      expect(findTotal(lines)).toBe(15.00);
    });

    // Test detecting the total line when OCR misreads letters as digits or symbols stick together
    it('handles OCR typos in total label and glued dollar signs', () => {
      expect(findTotal(['LATTE $5.25', 'T0TAL$5.25'])).toBe(5.25);
    });

    // Test preferring the amount whose preceding lines mathematically sum up to it
    it('prioritizes an amount explained by the sum of preceding amounts', () => {
      const lines = ['WRENCH $14.00', 'GST $0.70', 'BALANCE $14.70'];
      expect(findTotal(lines)).toBe(14.70);
    });

    // Test returning null when receipt lines contain only negative refunds or empty data
    it('returns null when no positive amounts exist', () => {
      expect(findTotal(['REFUND -10.00'])).toBeNull();
      expect(findTotal([])).toBeNull();
    });
  });

  describe('parseReceiptText', () => {
    // Test extracting cleaned merchant title, formatted total amount, and categorizing based on keywords
    it('extracts merchant title, formatted amount, and Food category', () => {
      const rawReceipt = 'STARBUCKS COFFEE\nAmericano $4.25\nTotal $4.25';
      const result = parseReceiptText(rawReceipt);
      expect(result).toEqual({ title: 'Starbucks Coffee', amount: '4.25', category: 'Food' });
    });

    // Test preserving special border characters for merchant names according to current code logic
    it('preserves decorative asterisks from merchant names', () => {
      const rawReceipt = '*** WALMART SUPERCENTRE ***\nTotal $10.00';
      const result = parseReceiptText(rawReceipt);
      expect(result.title).toBe('*** Walmart Supercentre ***');
    });

    // Test extracting a single line receipt safely and correctly assigning it to Food based on coffee keyword
    it('handles a single line receipt string without crashing', () => {
      const result = parseReceiptText('JUST COFFEE $2.00');
      expect(result.amount).toBe('2.00');
      expect(result.category).toBe('Food');
    });

    // Test classifying fuel and transit receipts under the Transport category automatically
    it('classifies gas station and transit receipts under Transport', () => {
      const rawReceipt = 'SHELL CANADA\nTOTAL $64.80';
      const result = parseReceiptText(rawReceipt);
      expect(result.category).toBe('Transport');
    });

    // Test applying user-saved merchant category overrides instead of default rules
    it('uses saved merchant category overrides when available', () => {
      const result = parseReceiptText('CUSTOM MART\nTotal $10.00', { 'custom mart': 'Utilities' });
      expect(result.category).toBe('Utilities');
    });

    // Test handling completely blank or unreadable OCR text gracefully without throwing errors
    it('returns empty title and amount with Other category for blank or unreadable OCR text', () => {
      expect(parseReceiptText('   \n\n   *** ###   \n  ')).toEqual({ title: '', amount: '', category: 'Other' });
    });
  });
});

