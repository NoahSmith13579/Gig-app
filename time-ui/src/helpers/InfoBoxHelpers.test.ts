import Cost from '../entities/Cost';
import DayWorked from '../entities/DayWorked';
import {
  calcProfit,
  calcProfitPerHour,
  calcReturnOnInvestment,
  calcTCost,
  calcTRev,
  calcTTimeWorked,
  conditionalFormattingIB,
} from './InfoBoxHelpers';

// Costs and revenues have the same shape
const items = (...amounts: number[]): Cost[] =>
  amounts.map((amount, i) => ({
    id: `item-${i}`,
    name: 'Item',
    amount,
    date: new Date(2024, 0, 1),
  }));

const days = (...hours: number[]): DayWorked[] =>
  hours.map((h, i) => ({
    id: `day-${i}`,
    projectId: 'project-1',
    notes: '',
    startDate: new Date(2024, 0, 1),
    timeWorked: h * 3600,
  }));

describe('project totals', () => {
  it('adds up revenues, costs, and hours worked', () => {
    expect(calcTRev(items(220, 180, 200))).toBe(600);
    expect(calcTCost(items(120, 25, 45, 60))).toBe(250);
    expect(calcTTimeWorked(days(6, 8, 1.5))).toBe(15.5);
  });

  it('is zero for a project with no entries', () => {
    expect(calcTRev([])).toBe(0);
    expect(calcTCost([])).toBe(0);
    expect(calcTTimeWorked([])).toBe(0);
    expect(calcProfit([], [])).toBe(0);
    expect(calcProfitPerHour([], [], [])).toBe(0);
    expect(calcReturnOnInvestment([], [])).toBe(0);
  });

  it('subtracts costs from revenues, going negative for a loss', () => {
    expect(calcProfit(items(100, 150), items(600))).toBe(350);
    expect(calcProfit(items(100), items(40))).toBe(-60);
  });
});

describe('rounding', () => {
  it('rounds totals to two decimals', () => {
    expect(calcTRev(items(0.1, 0.2))).toBe(0.3);
    expect(calcTCost(items(0.1, 0.2))).toBe(0.3);
    expect(calcProfit(items(0.1), items(0.3))).toBe(0.2);
    expect(calcTTimeWorked(days(1 / 3))).toBe(0.33);
  });

  it('uses exact hours for profit per hour', () => {
    expect(calcProfitPerHour([], items(100), days(1 / 3))).toBe(300);
  });
});

describe('calcProfitPerHour', () => {
  it('divides profit by hours worked, rounded to two decimals', () => {
    expect(calcProfitPerHour(items(250), items(600), days(12, 8))).toBe(17.5);
    expect(calcProfitPerHour([], items(100), days(3))).toBe(33.33);
    expect(calcProfitPerHour(items(100), [], days(3))).toBe(-33.33);
  });

  it('is infinite when there is profit but no time worked', () => {
    expect(calcProfitPerHour([], items(100), [])).toBe(Infinity);
  });
});

describe('calcReturnOnInvestment', () => {
  it('gives profit as a percentage of cost, rounded to two decimals', () => {
    expect(calcReturnOnInvestment(items(250), items(600))).toBe(140);
    expect(calcReturnOnInvestment(items(300), items(400))).toBe(33.33);
    expect(calcReturnOnInvestment(items(300), items(100))).toBe(-66.67);
  });

  it('is infinite when there is revenue but no cost', () => {
    expect(calcReturnOnInvestment([], items(100))).toBe(Infinity);
  });
});

describe('conditionalFormattingIB', () => {
  it('formats positive values green and negative values red', () => {
    expect(conditionalFormattingIB(0.5)).toBe('green');
    expect(conditionalFormattingIB(-0.5)).toBe('red');
  });

  it('leaves zero values in the default text color', () => {
    expect(conditionalFormattingIB(0)).toBe('');
  });
});
