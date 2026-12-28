/**
 * Validates and whitelists client supplied project data. Anything that isn't
 * an expected field is dropped, so clients can't store arbitrary documents.
 */
class BadRequestError extends Error {
    constructor(message) {
        super(message);
        this.status = 400;
    }
}

const MAX_TEXT = 1000;
const MAX_DESCRIPTION = 10000;

const isObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const fail = (message) => {
    throw new BadRequestError(message);
};

const object = (value, field) =>
    isObject(value) ? value : fail(`${field} must be an object`);

const list = (value, field, parseItem) =>
    Array.isArray(value)
        ? value.map((item, i) =>
              parseItem(object(item, `${field}[${i}]`), `${field}[${i}]`)
          )
        : fail(`${field} must be a list`);

const text = (value, field, { required = false, max = MAX_TEXT } = {}) => {
    if (typeof value !== "string") fail(`${field} must be text`);
    if (required && value.trim() === "") fail(`${field} is required`);
    if (value.length > max) fail(`${field} is too long`);
    return value;
};

const nonNegativeNumber = (value, field) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : fail(`${field} must be a positive number`);

const date = (value, field) =>
    typeof value === "string" && !Number.isNaN(Date.parse(value))
        ? value
        : fail(`${field} must be a date`);

const lineItem = (item, field) => ({
    id: text(item.id, `${field}.id`, { required: true }),
    name: text(item.name, `${field}.name`),
    amount: nonNegativeNumber(item.amount, `${field}.amount`),
    date: date(item.date, `${field}.date`),
});

const dayWorked = (item, field) => ({
    id: text(item.id, `${field}.id`, { required: true }),
    projectId: text(item.projectId ?? "", `${field}.projectId`),
    notes: text(item.notes ?? "", `${field}.notes`),
    startDate: date(item.startDate, `${field}.startDate`),
    timeWorked: nonNegativeNumber(item.timeWorked, `${field}.timeWorked`),
});

/** The parts of a project that can change after it has been created. */
const parseProjectUpdate = (body) => {
    const profit = object(object(body, "project").profit, "profit");
    return {
        profit: {
            costs: list(profit.costs, "profit.costs", lineItem),
            revenues: list(profit.revenues, "profit.revenues", lineItem),
        },
        daysWorked: list(body.daysWorked, "daysWorked", dayWorked),
    };
};

const parseNewProject = (body) => ({
    name: text(object(body, "project").name, "name", { required: true }),
    description:
        body.description === null || body.description === undefined
            ? null
            : text(body.description, "description", { max: MAX_DESCRIPTION }),
    owner: text(body.owner, "owner", { required: true }),
    ...parseProjectUpdate({
        profit: body.profit ?? { costs: [], revenues: [] },
        daysWorked: body.daysWorked ?? [],
    }),
});

module.exports = { BadRequestError, parseNewProject, parseProjectUpdate };
