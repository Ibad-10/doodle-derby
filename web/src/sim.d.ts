import type { MainModule, MjModel, MjData } from '@mujoco/mujoco'
import type {Creature} from './game'
export class Racer {
  constructor(m:MainModule,c:Creature)
  model:MjModel
  data:MjData
  x:number;y:number;time:number;speed:number;progress:number;world:string
  finishX:number;edges:number[];gears:Creature['gears'];gear:number;falls:number;stamina:number;finishedAt:number|null
  meta:Creature['race']['meta']
  segment():number
  shapes():{geom:number,body:number,kind:string,radius:number,halfLength:number}[]
  update(dt:number,c:{throttle:number,gear:number,steer?:number,sprint?:boolean,jump?:boolean}):{type:string}[]
  dispose():void
}
