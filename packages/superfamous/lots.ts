// The ordinary buildings of the hub city, lot by lot: where each stands, how tall
// its storeys are, and what hangs on it. Laid out once (t-053) and kept as data,
// so that the city can be dressed again without a wall, a shop front, a hidden
// ball or a place of the town moving. Metres, north up.
export type Lot = {
  /** Column and row of its block (BLOCKS in plan.ts). */
  block: [number, number]
  at: [number, number]; size: [number, number]
  /** The height of each storey block above the shops; every one after the first is narrower. */
  steps: number[]
  /** The sides that stand on a street, in quarter turns from north through east. */
  faces: number[]
  roof: 'ears' | 'tank' | 'boxes' | 'garden' | 'mast'
  /** Machinery on the roof: x, z, width, height, depth. */
  boxes?: number[][]
  /** A screen: side, height of its foot, width. A blade sign: side, how far along it, its height. */
  hung: ['screen' | 'blade', number, number, number][]
}
export const LOTS: readonly Lot[] = [
  { block: [0,0], at: [-99.01, -99.06], size: [9.58, 9.49], steps: [9.61], faces: [-1,2], roof: 'mast', hung: [['screen', -1, 8.4, 7.49], ['screen', 2, 8.4, 7.58]] },
  { block: [0,0], at: [-99.01, -87.96], size: [9.58, 7.51], steps: [7.15], faces: [-1,0], roof: 'garden', hung: [['blade', 0, -3.89, 4.55]] },
  { block: [0,0], at: [-87.91, -99.06], size: [7.42, 9.49], steps: [4.76], faces: [1,2], roof: 'ears', hung: [['blade', 1, -3.84, 4]] },
  { block: [0,0], at: [-87.91, -87.96], size: [7.42, 7.51], steps: [6.96], faces: [1,0], roof: 'mast', hung: [['blade', 1, 2.86, 4.36], ['blade', 0, 2.81, 4.36]] },
  { block: [0,1], at: [-99.46, -64.7], size: [8.67, 10.21], steps: [8.2], faces: [-1,2], roof: 'mast', hung: [['blade', -1, -4.2, 5.6]] },
  { block: [0,1], at: [-99.46, -52.6], size: [8.67, 8.79], steps: [4.25], faces: [-1,0], roof: 'ears', hung: [['blade', -1, -3.5, 4]] },
  { block: [0,1], at: [-88.36, -64.7], size: [8.33, 10.21], steps: [13.79], faces: [1,2], roof: 'ears', hung: [['screen', 1, 8.81, 8.21], ['blade', 2, 3.26, 8]] },
  { block: [0,1], at: [-88.36, -52.6], size: [8.33, 8.79], steps: [12.31], faces: [1,0], roof: 'garden', hung: [['blade', 1, 3.5, 8], ['blade', 0, -3.26, 8]] },
  { block: [0,2], at: [-98.88, -28.75], size: [9.84, 10.09], steps: [15.55], faces: [-1,2], roof: 'mast', hung: [['screen', -1, 8.81, 8.09], ['blade', 2, 4.02, 8]] },
  { block: [0,2], at: [-98.88, -16.65], size: [9.84, 8.91], steps: [7.78], faces: [-1,0], roof: 'garden', hung: [['blade', -1, 3.55, 5.18], ['blade', 0, 4.02, 5.18]] },
  { block: [0,2], at: [-87.78, -28.75], size: [7.16, 10.09], steps: [11.91], faces: [1,2], roof: 'ears', hung: [['screen', 1, 8.67, 8.09], ['screen', 2, 8.49, 5.16]] },
  { block: [0,2], at: [-87.78, -16.65], size: [7.16, 8.91], steps: [5.4], faces: [1,0], roof: 'ears', hung: [['blade', 1, 3.55, 4], ['blade', 0, -2.68, 4]] },
  { block: [0,4], at: [-99.16, 52.19], size: [9.28, 7.99], steps: [9.78], faces: [-1,2], roof: 'garden', hung: [['blade', -1, 3.09, 7.18], ['blade', 2, 3.74, 7.18]] },
  { block: [0,4], at: [-99.16, 64.29], size: [9.28, 11.01], steps: [9.94], faces: [-1,0], roof: 'tank', hung: [['screen', -1, 8.4, 9.01], ['screen', 0, 8.4, 7.28]] },
  { block: [0,4], at: [-88.06, 52.19], size: [7.72, 7.99], steps: [6.68], faces: [1,2], roof: 'mast', hung: [['blade', 1, 3.09, 4.08]] },
  { block: [0,4], at: [-88.06, 64.29], size: [7.72, 11.01], steps: [12.23], faces: [1,0], roof: 'garden', hung: [['screen', 1, 8.42, 9.01], ['screen', 0, 8.68, 5.72]] },
  { block: [0,5], at: [-99.4, 88.68], size: [8.8, 8.96], steps: [2.6], faces: [-1,2], roof: 'ears', hung: [['blade', -1, 3.58, 4], ['blade', 2, -3.5, 4]] },
  { block: [0,5], at: [-99.4, 99.78], size: [8.8, 8.04], steps: [2.6], faces: [-1,0], roof: 'ears', hung: [] },
  { block: [0,5], at: [-88.3, 88.68], size: [8.2, 8.96], steps: [7.93], faces: [1,2], roof: 'garden', hung: [['blade', 1, -3.58, 5.33], ['blade', 2, -3.2, 5.33]] },
  { block: [0,5], at: [-88.3, 99.78], size: [8.2, 8.04], steps: [3.17], faces: [1,0], roof: 'ears', hung: [['blade', 1, -3.12, 4], ['blade', 0, 3.2, 4]] },
  { block: [1,0], at: [-64.96, -98.86], size: [9.69, 9.89], steps: [5.71], faces: [-1,2], roof: 'ears', hung: [['blade', 2, -3.94, 4]] },
  { block: [1,0], at: [-64.96, -87.76], size: [9.69, 7.11], steps: [8.18], faces: [-1,0], roof: 'ears', hung: [['blade', -1, -2.66, 5.58], ['blade', 0, -3.94, 5.58]] },
  { block: [1,0], at: [-52.86, -98.86], size: [9.31, 9.89], steps: [5.29], faces: [1,2], roof: 'garden', hung: [] },
  { block: [1,0], at: [-52.86, -87.76], size: [9.31, 7.11], steps: [4.47], faces: [1,0], roof: 'mast', hung: [['blade', 1, -2.66, 4], ['blade', 0, 3.76, 4]] },
  { block: [1,3], at: [-64.86, 17.65], size: [9.88, 10.89], steps: [20.7, 9.24, 8.17], faces: [-1,2], roof: 'tank', hung: [['screen', -1, 16.39, 8.89], ['screen', 2, 16.53, 7.88]] },
  { block: [1,3], at: [-64.86, 29.75], size: [9.88, 8.11], steps: [13.99, 12.4], faces: [-1,0], roof: 'garden', hung: [['blade', -1, -3.15, 8], ['screen', 0, 10.44, 7.88]] },
  { block: [1,3], at: [-52.76, 17.65], size: [9.12, 10.89], steps: [18.42, 9.46, 9.04], faces: [1,2], roof: 'tank', hung: [['screen', 1, 9.46, 8.89], ['blade', 2, 3.66, 8]] },
  { block: [1,3], at: [-52.76, 29.75], size: [9.12, 8.11], steps: [14.9, 9.64], faces: [1,0], roof: 'mast', hung: [['screen', 1, 11.78, 6.11], ['blade', 0, 3.66, 8]] },
  { block: [1,5], at: [-64.33, 88.01], size: [10.95, 7.61], steps: [12.14], faces: [-1,2], roof: 'tank', hung: [['blade', -1, 2.91, 8], ['screen', 2, 8.49, 8.95]] },
  { block: [1,5], at: [-64.33, 99.11], size: [10.95, 9.39], steps: [3.91], faces: [-1,0], roof: 'mast', hung: [['blade', -1, 3.79, 4], ['blade', 0, -4.57, 4]] },
  { block: [1,5], at: [-52.23, 88.01], size: [8.05, 7.61], steps: [3.65], faces: [1,2], roof: 'tank', hung: [['blade', 1, -2.91, 4]] },
  { block: [1,5], at: [-52.23, 99.11], size: [8.05, 9.39], steps: [4.99], faces: [1,0], roof: 'boxes', boxes: [[-50.27,100.53,1.92,0.93,1.99],[-52.26,100.33,1.26,1.59,2.18],[-50.31,100.93,1.82,1.64,1.99]], hung: [['blade', 1, 3.79, 4], ['blade', 0, 3.13, 4]] },
  { block: [2,0], at: [-29.57, -100.3], size: [8.46, 7], steps: [13.57], faces: [-1,2], roof: 'ears', hung: [['screen', -1, 9.33, 5], ['blade', 2, 3.33, 8]] },
  { block: [2,0], at: [-29.57, -89.2], size: [8.46, 10], steps: [6.27], faces: [-1,0], roof: 'ears', hung: [['blade', -1, -4.1, 4], ['blade', 0, 3.33, 4]] },
  { block: [2,0], at: [-17.47, -100.3], size: [10.54, 7], steps: [5.73], faces: [1,2], roof: 'ears', hung: [['blade', 1, 2.6, 4], ['blade', 2, -4.37, 4]] },
  { block: [2,0], at: [-17.47, -89.2], size: [10.54, 10], steps: [14.4], faces: [1,0], roof: 'garden', hung: [['screen', 1, 8.82, 8], ['blade', 0, -4.37, 8]] },
  { block: [2,1], at: [-23, -59], size: [21.6, 21.6], steps: [19.62, 10.17, 6.34], faces: [0,1,2,-1], roof: 'garden', hung: [['blade', 0, 9.9, 8], ['screen', 1, 12.25, 12], ['screen', 2, 11.3, 12], ['blade', -1, 9.9, 8]] },
  { block: [2,4], at: [-23, 59], size: [21.6, 21.6], steps: [28.21, 13.93, 12.71], faces: [0,1,2,-1], roof: 'garden', hung: [['blade', 0, -9.9, 8], ['blade', 2, -9.9, 8], ['screen', -1, 21.28, 12]] },
  { block: [2,5], at: [-29.3, 88.37], size: [9.01, 8.34], steps: [7.88], faces: [-1,2], roof: 'mast', hung: [['blade', -1, -3.27, 5.28], ['blade', 2, 3.6, 5.28]] },
  { block: [2,5], at: [-29.3, 99.47], size: [9.01, 8.66], steps: [12.58], faces: [-1,0], roof: 'garden', hung: [['screen', -1, 8.75, 6.66], ['blade', 0, 3.6, 8]] },
  { block: [2,5], at: [-17.2, 88.37], size: [9.99, 8.34], steps: [10.02], faces: [1,2], roof: 'boxes', boxes: [[-17.93,87.06,1.42,1.45,1.65],[-15.04,89.99,2.02,1.77,1.95],[-15.14,90,1.42,1.46,1.21]], hung: [['screen', 1, 8.4, 6.34], ['screen', 2, 8.4, 7.99]] },
  { block: [2,5], at: [-17.2, 99.47], size: [9.99, 8.66], steps: [10.02], faces: [1,0], roof: 'boxes', boxes: [[-14.04,98.78,1.52,1,2.03],[-15.64,97.76,1.93,1.08,2.26],[-15.54,100.71,1.67,0.93,1.86]], hung: [['screen', 0, 8.4, 7.99]] },
  { block: [3,0], at: [17.55, -99.71], size: [10.71, 8.18], steps: [14.78], faces: [-1,2], roof: 'mast', hung: [['screen', -1, 9.77, 6.18], ['screen', 2, 8.95, 8.71]] },
  { block: [3,0], at: [17.55, -88.61], size: [10.71, 8.82], steps: [13.84], faces: [-1,0], roof: 'boxes', boxes: [[16.15,-90.92,1.41,0.84,1.94],[15.36,-90.82,2.06,1.12,1.82],[19.1,-88.97,2.03,0.83,1.71]], hung: [] },
  { block: [3,0], at: [29.65, -99.71], size: [8.29, 8.18], steps: [12.75], faces: [1,2], roof: 'boxes', boxes: [[29.46,-99.94,2.17,0.82,1.47],[31.52,-101.81,1.7,1.44,2.38],[30.43,-100.89,1.67,1.78,1.41]], hung: [['screen', 1, 8.87, 6.18], ['screen', 2, 8.63, 6.29]] },
  { block: [3,0], at: [29.65, -88.61], size: [8.29, 8.82], steps: [10.65], faces: [1,0], roof: 'tank', hung: [['screen', 1, 8.4, 6.82], ['blade', 0, -3.25, 8]] },
  { block: [3,1], at: [17.7, -64.75], size: [10.99, 10.1], steps: [13.98, 10.33], faces: [-1,2], roof: 'boxes', boxes: [[16.08,-64.94,1.96,0.8,2.1],[17.57,-63.81,1.43,0.83,1.44],[17.28,-63.91,2.03,0.82,1.79]], hung: [['screen', -1, 12.3, 8.1]] },
  { block: [3,1], at: [17.7, -52.65], size: [10.99, 8.9], steps: [19.38, 8.25, 6.62], faces: [-1,0], roof: 'mast', hung: [['blade', 0, 4.6, 8]] },
  { block: [3,1], at: [29.8, -64.75], size: [8.01, 10.1], steps: [9.68, 7.68], faces: [1,2], roof: 'tank', hung: [['screen', 1, 10.6, 8.1], ['blade', 2, -3.1, 8]] },
  { block: [3,1], at: [29.8, -52.65], size: [8.01, 8.9], steps: [19.86, 7.99, 9.04], faces: [1,0], roof: 'tank', hung: [['screen', 1, 15.61, 6.9]] },
  { block: [3,4], at: [16.36, 53.44], size: [8.33, 10.47], steps: [10.45, 6.61], faces: [-1,2], roof: 'boxes', boxes: [[16.27,53.84,1.96,1.12,1.85],[15.98,52.81,1.3,1.07,1.42],[16.23,55.64,1.51,1.24,1.54]], hung: [['screen', -1, 8.92, 8.47]] },
  { block: [3,4], at: [16.36, 65.54], size: [8.33, 8.53], steps: [18.12, 9.28, 10.71], faces: [-1,0], roof: 'mast', hung: [['blade', -1, 3.36, 8], ['blade', 0, -3.26, 8]] },
  { block: [3,4], at: [28.46, 53.44], size: [10.67, 10.47], steps: [22.74, 7.8, 7.95], faces: [1,2], roof: 'garden', hung: [['screen', 1, 10.69, 8.47], ['screen', 2, 17.22, 8.67]] },
  { block: [3,4], at: [28.46, 65.54], size: [10.67, 8.53], steps: [8.46, 7.52], faces: [1,0], roof: 'mast', hung: [['screen', 1, 9.95, 6.53], ['screen', 0, 8.96, 8.67]] },
  { block: [4,0], at: [52.81, -99], size: [9.22, 9.61], steps: [11.64], faces: [-1,2], roof: 'tank', hung: [['screen', -1, 8.66, 7.61], ['screen', 2, 8.6, 7.22]] },
  { block: [4,0], at: [52.81, -87.9], size: [9.22, 7.39], steps: [12.77], faces: [-1,0], roof: 'garden', hung: [['blade', -1, 2.8, 8], ['blade', 0, 3.71, 8]] },
  { block: [4,0], at: [64.91, -99], size: [9.78, 9.61], steps: [11.12], faces: [1,2], roof: 'mast', hung: [['screen', 1, 8.53, 7.61], ['screen', 2, 8.48, 7.78]] },
  { block: [4,0], at: [64.91, -87.9], size: [9.78, 7.39], steps: [8.15], faces: [1,0], roof: 'garden', hung: [] },
  { block: [4,1], at: [52.17, -64.32], size: [7.94, 10.96], steps: [15.74, 6.75, 5.16], faces: [-1,2], roof: 'garden', hung: [['blade', -1, 4.58, 8], ['screen', 2, 12.31, 5.94]] },
  { block: [4,1], at: [52.17, -52.22], size: [7.94, 8.04], steps: [19.13, 8.75, 5.45], faces: [-1,0], roof: 'ears', hung: [['blade', -1, 3.12, 8], ['screen', 0, 8.73, 5.94]] },
  { block: [4,1], at: [64.27, -64.32], size: [11.06, 10.96], steps: [15.02, 8.71, 7.57], faces: [1,2], roof: 'ears', hung: [['blade', 1, 4.58, 8], ['blade', 2, 4.63, 8]] },
  { block: [4,1], at: [64.27, -52.22], size: [11.06, 8.04], steps: [15.56, 7.63, 6.76], faces: [1,0], roof: 'garden', hung: [['blade', 1, -3.12, 8], ['screen', 0, 13.28, 9.06]] },
  { block: [4,3], at: [53.38, 16.85], size: [10.35, 9.3], steps: [23.15, 8.02, 7.34], faces: [-1,2], roof: 'mast', hung: [['screen', -1, 11.39, 7.3], ['blade', 2, -4.28, 8]] },
  { block: [4,3], at: [53.38, 28.95], size: [10.35, 9.7], steps: [11.6, 7.99], faces: [-1,0], roof: 'ears', hung: [['screen', -1, 10.46, 7.7], ['screen', 0, 10.81, 8.35]] },
  { block: [4,3], at: [65.48, 16.85], size: [8.65, 9.3], steps: [20.69, 8.02, 5.09], faces: [1,2], roof: 'ears', hung: [['blade', 1, -3.75, 8], ['blade', 2, -3.42, 8]] },
  { block: [4,3], at: [65.48, 28.95], size: [8.65, 9.7], steps: [15.86, 11.78, 7.35], faces: [1,0], roof: 'mast', hung: [['screen', 1, 9.53, 7.7], ['blade', 0, -3.42, 8]] },
  { block: [4,5], at: [59, 94], size: [21.6, 19.6], steps: [13.09], faces: [0,1,2,-1], roof: 'ears', hung: [['blade', 0, 9.9, 8], ['screen', 1, 8.5, 12], ['blade', 2, -9.9, 8], ['screen', -1, 8.75, 12]] },
  { block: [5,0], at: [87.89, -99.25], size: [7.39, 9.11], steps: [5.63], faces: [-1,2], roof: 'boxes', boxes: [[86.62,-99.41,2.36,0.94,1.46],[85.76,-97.51,1.79,1.55,1.36],[89.42,-101.39,1.76,1.07,2]], hung: [['blade', -1, 3.65, 4]] },
  { block: [5,0], at: [87.89, -88.15], size: [7.39, 7.89], steps: [2.87], faces: [-1,0], roof: 'boxes', boxes: [[89.2,-87.38,1.42,1.42,1.48],[85.73,-89.81,1.94,1.22,2.34],[87.33,-85.91,1.51,1.63,2.31]], hung: [['blade', -1, 3.05, 4]] },
  { block: [5,0], at: [98.99, -99.25], size: [9.61, 9.11], steps: [8.3], faces: [1,2], roof: 'mast', hung: [['blade', 1, 3.65, 5.7], ['blade', 2, -3.91, 5.7]] },
  { block: [5,0], at: [98.99, -88.15], size: [9.61, 7.89], steps: [9.54], faces: [1,0], roof: 'tank', hung: [['screen', 1, 8.4, 5.89], ['blade', 0, -3.91, 6.94]] },
  { block: [5,1], at: [94, -59], size: [19.6, 21.6], steps: [12.83, 8.16], faces: [0,1,2,-1], roof: 'garden', hung: [['screen', 0, 8.89, 12], ['screen', 1, 8.73, 12], ['blade', 2, 8.9, 8], ['screen', -1, 10.69, 12]] },
  { block: [5,2], at: [88.32, -28.89], size: [8.24, 9.81], steps: [13.06], faces: [-1,2], roof: 'boxes', boxes: [[87.93,-27.5,1.7,1.26,1.76],[86.63,-30.43,1.76,0.92,2.28],[86.86,-28.6,1.99,1.57,1.91]], hung: [['blade', -1, -4.01, 8], ['blade', 2, 3.22, 8]] },
  { block: [5,2], at: [88.32, -16.79], size: [8.24, 9.19], steps: [7.06], faces: [-1,0], roof: 'tank', hung: [['blade', -1, -3.69, 4.46], ['blade', 0, 3.22, 4.46]] },
  { block: [5,2], at: [99.42, -28.89], size: [8.76, 9.81], steps: [10.8], faces: [1,2], roof: 'boxes', boxes: [[101.14,-28.87,1.93,1.56,2.3],[100.02,-31.18,1.77,0.85,1.53],[101.41,-31.51,2.35,1.36,2.05]], hung: [['blade', 1, 4.01, 8], ['screen', 2, 8.41, 6.76]] },
  { block: [5,2], at: [99.42, -16.79], size: [8.76, 9.19], steps: [10.15], faces: [1,0], roof: 'mast', hung: [['screen', 1, 8.4, 7.19], ['screen', 0, 8.4, 6.76]] },
  { block: [5,3], at: [87.81, 16.99], size: [7.21, 9.58], steps: [14.02], faces: [-1,2], roof: 'garden', hung: [['screen', -1, 8.62, 7.58], ['blade', 2, 2.71, 8]] },
  { block: [5,3], at: [87.81, 29.09], size: [7.21, 9.42], steps: [13], faces: [-1,0], roof: 'garden', hung: [['screen', -1, 8.45, 7.42], ['blade', 0, -2.71, 8]] },
  { block: [5,3], at: [98.91, 16.99], size: [9.79, 9.58], steps: [9.29], faces: [1,2], roof: 'mast', hung: [['screen', 1, 8.4, 7.58], ['screen', 2, 8.4, 7.79]] },
  { block: [5,3], at: [98.91, 29.09], size: [9.79, 9.42], steps: [8.11], faces: [1,0], roof: 'boxes', boxes: [[99.56,30.17,1.52,1.36,1.89],[100.5,29.18,2.16,1.66,1.96],[97.97,26.84,2.03,1.36,1.63]], hung: [['blade', 1, -3.81, 5.51]] },
  { block: [5,5], at: [88.01, 88.93], size: [7.61, 9.46], steps: [2.6], faces: [-1,2], roof: 'mast', hung: [['blade', -1, -3.83, 4], ['blade', 2, -2.91, 4]] },
  { block: [5,5], at: [88.01, 100.03], size: [7.61, 7.54], steps: [6.47], faces: [-1,0], roof: 'boxes', boxes: [[89.13,101.2,2.34,1.16,2.08],[86.23,99.71,1.29,0.9,2.18],[89.72,100.62,1.29,1.2,2.1]], hung: [['blade', -1, 2.87, 4], ['blade', 0, -2.91, 4]] },
  { block: [5,5], at: [99.11, 88.93], size: [9.39, 9.46], steps: [7.16], faces: [1,2], roof: 'tank', hung: [['blade', 1, 3.83, 4.56], ['blade', 2, 3.79, 4.56]] },
  { block: [5,5], at: [99.11, 100.03], size: [9.39, 7.54], steps: [6.35], faces: [1,0], roof: 'tank', hung: [['blade', 1, -2.87, 4], ['blade', 0, 3.79, 4]] },
]
/** A skip in the alley of each cut block, to hide behind. */
export const SKIPS: readonly [number, number][] = [[-93.12, -94.16], [-94.03, -63.41], [-92.86, -20.97], [-93.42, 60.55], [-93.9, 92.89], [-59.01, -87.58], [-58.82, 20.63], [-57.75, 88.73], [-24.24, -93.9], [-23.69, 98.29], [24.01, -97.27], [24.29, -62.91], [21.63, 62.91], [58.52, -92.34], [57.24, -56.72], [59.65, 26.84], [92.69, -98.84], [93.54, -27.69], [92.51, 19.47], [92.91, 99.11]]
