import { fixtures, request, type Course, type Creature, type Finish } from '../game'
import { colourPicture } from '../Crayon'
import type { Book } from '../Workshop'

export async function sample(query: URLSearchParams, world: string) {
  const id=world==='mountain'?'ridge':'lake'
  const [bots,log,courses] = await Promise.all([fixtures(id),
    request<{creature:Creature;events:Book['events']}>('/fixtures/workshop.json'),request<Course[]>('/fixtures/riddles.json')])
  const count = Math.min(5,Math.max(1,Math.trunc(Number(query.get('count')))||5))
  const dnf = query.get('scene')==='dnf'
  const place = dnf ? count : Math.min(count,Math.max(1,Math.trunc(Number(query.get('place')))||3))
  const team = await Promise.all([bots[1],bots[0],bots[2],bots[3],log.creature].slice(0,count)
    .map(async c=>({...c,doodle:await colourPicture(c)})))
  const order = team.slice(1).map((_,i)=>i+1)
  order.splice(place-1,0,0)
  // The penguin's recorded lake run in record.mjs. Only the lineup is staged.
  const f: Finish = {order,place,dnf,time:12.84,falls:0,splits:[]}
  const course = courses.find(c=>c.id===id)!
  const book: Book = {team,events:log.events,id:team[0].id,demo:true}
  return {book,art:team[0],course,f}
}
