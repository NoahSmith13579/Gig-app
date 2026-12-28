import Cost from '../entities/Cost';
import DayWorked from '../entities/DayWorked';
import Revenue from '../entities/Revenue';

// Also hides floating point errors, such as 0.1 + 0.2 = 0.30000000000000004
const roundToTwo = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const calcTRev = (revenues: Revenue[]): number => {
  const reducer = (acc: number, curr: Revenue) => acc + curr.amount;

  const TotalRev = revenues.reduce(reducer, 0);

  return roundToTwo(TotalRev);
};

const calcTCost = (costs: Cost[]): number => {
  const reducer = (acc: number, curr: Cost) => acc + curr.amount;

  const TotalCost = costs.reduce(reducer, 0);

  return roundToTwo(TotalCost);
};

const calcProfit = (costs: Cost[], revenues: Revenue[]): number => {
  const Profit = calcTRev(revenues) - calcTCost(costs);

  return roundToTwo(Profit);
};

const sumHours = (daysWorked: DayWorked[]): number => {
  const reducer = (acc: number, curr: DayWorked) => acc + curr.timeWorked;

  const TotalTimeWorked = daysWorked.reduce(reducer, 0) / 3600;

  return TotalTimeWorked;
};

const calcTTimeWorked = (daysWorked: DayWorked[]): number =>
  roundToTwo(sumHours(daysWorked));

const calcProfitPerHour = (
  costs: Cost[],
  revenues: Revenue[],
  daysWorked: DayWorked[]
): number => {
  // Uses the exact hours, since rounding them first would skew the rate
  let ProfitPerHour = roundToTwo(
    calcProfit(costs, revenues) / sumHours(daysWorked)
  );
  if (isNaN(ProfitPerHour)) {
    ProfitPerHour = 0;
  }
  return ProfitPerHour;
};

const calcReturnOnInvestment = (costs: Cost[], revenues: Revenue[]): number => {
  const Profit = calcProfit(costs, revenues);
  const Cost = calcTCost(costs);

  let ROI = roundToTwo((Profit / Cost) * 100);
  if (isNaN(ROI)) {
    ROI = 0;
  }

  return ROI;
};

const conditionalFormattingIB = (func: number): string => {
  if (func > 0) {
    return 'green';
  }
  if (func < 0) {
    return 'red';
  }
  return '';
};

export {
  calcTRev,
  calcTCost,
  calcProfit,
  calcTTimeWorked,
  calcProfitPerHour,
  calcReturnOnInvestment,
  conditionalFormattingIB,
};
