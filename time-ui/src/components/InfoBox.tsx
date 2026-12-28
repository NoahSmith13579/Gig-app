import Project from '../entities/Project';
import {
  calcTRev,
  calcTCost,
  calcProfit,
  calcTTimeWorked,
  calcProfitPerHour,
  calcReturnOnInvestment,
  conditionalFormattingIB,
} from '../helpers/InfoBoxHelpers';

interface InfoBoxProps {
  project: Project;
}

const InfoBox: React.FC<InfoBoxProps> = ({
  project: { profit, daysWorked, description },
}) => {
  const costs = profit.costs;
  const revenues = profit.revenues;

  const totalRevenue = calcTRev(revenues);
  const totalCost = calcTCost(costs);
  const totalProfit = calcProfit(costs, revenues);
  const totalTimeWorked = calcTTimeWorked(daysWorked);
  const ProfitPerHour = calcProfitPerHour(costs, revenues, daysWorked);
  const ROI = calcReturnOnInvestment(costs, revenues);

  return (
    <section className='card project-summary'>
      <h2 className='summary-title'>Project overview</h2>
      <ul className='project-summary-list'>
        <li>
          Total Revenue: ${' '}
          <span className={conditionalFormattingIB(totalRevenue)}>
            {totalRevenue}
          </span>
        </li>
        <li>
          Total Cost: ${' '}
          <span className={conditionalFormattingIB(-totalCost)}>
            {totalCost}
          </span>
        </li>
        <li>
          Profit: ${' '}
          <span className={conditionalFormattingIB(totalProfit)}>
            {totalProfit}
          </span>
        </li>
        <li>
          Total Time Worked: <span>
            {totalTimeWorked}{' '}
          {totalTimeWorked === 1 ? 'hour' : 'hours'}
          </span>

        </li>
        <li>
          {' '}
          Profit per Hour: ${' '}
          <span className={conditionalFormattingIB(ProfitPerHour)}>
            {Math.abs(ProfitPerHour) === Infinity ? 'N/A' : ProfitPerHour}
          </span>
        </li>
        <li>
          ROI:{' '}
          <span className={conditionalFormattingIB(ROI)}>
            {Math.abs(ROI) === Infinity ? 'N/A' : `${ROI}%`}
          </span>
        </li>
        {description?.length !== 0 && (
          <li>
            Description:
            <div className='card' id='infobox-desc'>
              <h5>{description}</h5>
            </div>
          </li>
        )}
      </ul>
    </section>
  );
};

export default InfoBox;
