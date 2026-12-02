export const gaugeFixture = { value: 96.4 };
export const lineBandFixture = {
  labels: ['#1', '#2', '#3', '#4', '#5'],
  points: [10.1, 9.8, 10.0, 10.3, 9.9],
  nominal: 10,
  usl: 10.5,
  lsl: 9.5,
};
export const stackedBarFixture = {
  categories: ['M01', 'M02', 'M03'],
  done: [12, 8, 15],
  remaining: [3, 7, 2],
};
export const sparklineFixture = [10.1, 9.8, 10.4, 9.9, 10.2, 9.7, 10.0];
export const sampleFixture = [9.9, 10.1, 10.0, 9.8, 10.2, 10.1, 9.95, 10.05, 9.9, 10.2];
export const xbarRFixture = [
  [10.0, 10.1, 9.9],
  [10.2, 9.8, 10.0],
  [9.9, 10.0, 10.1],
  [10.1, 10.2, 9.9],
];
export const cpkFixture = { values: sampleFixture, usl: 10.5, lsl: 9.5 };
