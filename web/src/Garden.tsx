import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Racer } from './sim.js'
import { lane } from './Snowplay'

export function Jelly({map,x,length,racers}:{map:T.Texture;x:number;length:number;racers:Racer[]}){
  const sheet=useRef<T.PlaneGeometry>(null!)
  const still=useMemo(()=>matchMedia('(prefers-reduced-motion:reduce)').matches,[])
  useFrame(()=>{
    if(still)return
    const positions=sheet.current.attributes.position
    for(let n=0;n<positions.count;n++){
      const px=positions.getX(n)+x+length/2,py=positions.getY(n)
      let height=0
      for(let i=0;i<racers.length;i++){
        const r=racers[i],dx=px-r.x,dy=py-lane(r,i)
        const d2=dx*dx+dy*dy
        if(d2<4)height+=.009*(4-d2)*Math.sin(7*Math.sqrt(d2)-11*r.time)
      }
      positions.setZ(n,height)
    }
    positions.needsUpdate=true
    sheet.current.computeVertexNormals()
  })
  return <mesh position-x={x+length/2} receiveShadow>
    <planeGeometry args={[length,7.6,Math.ceil(length*4),32]} ref={sheet}/>
    <meshPhysicalMaterial map={map} clearcoat={1} clearcoatRoughness={.09} roughness={.24} transparent opacity={.91}/>
  </mesh>
}

type Bit=[number,number,number,number,number,number,string,number?]
function Batch({bits,solid=false}:{bits:Bit[];solid?:boolean}){
  const ref=useRef<T.InstancedMesh>(null!)
  useLayoutEffect(()=>{
    const o=new T.Object3D(),color=new T.Color()
    bits.forEach(([x,y,z,w,d,h,tint,lean=0],i)=>{
      o.position.set(x,y,z)
      o.scale.set(w,d,h)
      o.rotation.y=lean
      o.updateMatrix()
      ref.current.setMatrixAt(i,o.matrix)
      ref.current.setColorAt(i,color.set(tint))
    })
    ref.current.instanceMatrix.needsUpdate=true
    if(ref.current.instanceColor)ref.current.instanceColor.needsUpdate=true
    ref.current.computeBoundingSphere()
  },[bits])
  return <instancedMesh ref={ref} args={[undefined,undefined,bits.length]}>
    {solid?<boxGeometry/>:<sphereGeometry args={[1,10,7]}/>}
    <meshStandardMaterial roughness={solid?.77:.33}/>
  </instancedMesh>
}

export function Borders({world,x,length}:{world:string;x:number;length:number}){
  const {round,square}=useMemo(()=>{
    const round:Bit[]=[],square:Bit[]=[]
    for(const side of [-1,1]){
      if(world==='grass'){
        for(const z of [.18,.6])square.push([length/2,4.66*side,z,length,.12,.14,'#fbd999'])
        for(let i=.18;i<length;i+=.47)square.push([i,4.58*side,.36,.29,.12,1.02,'#fff6de'])
        for(let i=0;i<length;i++){
          const y=side*(4.03+.13*Math.sin(i)),h=.36+.13*Math.cos(i*2)
          round.push([i,y,h/2,.027,.027,h/2,'#186735'],[i,y,h,.087,.09,.088,'#f5ac0b'])
          for(let k=0;k<5;k++){
            const a=k*Math.PI*.4
            round.push([i+.12*Math.sin(a),y,h+.12*Math.cos(a),.092,.06,.09,i%2?'#fffbe6':'#ff6983'])
          }
        }
      }else if(world==='mud'){
        for(let i=.9;i<length;i+=2.45){
          round.push([i,side*3.58,.005,.68,.29,.012,'#9d724e'],[i,side*3.53,.014,.58,.23,.011,'#775d50'])
          for(let k=0;k<4;k++){
            const a=.18*(k-1.5),h=.68+.21*Math.sin(k+i)
            round.push([i+a,4*side,h/2,.028,.03,h/2,'#658333',a],
              [i+a+h*a*.55,4*side,h,.065,.067,.16,'#733627',a])
          }
        }
      }
    }
    return {round,square}
  },[length,world])
  return <group position-x={x}>
    {!!round.length&&<Batch bits={round}/>}
    {!!square.length&&<Batch bits={square} solid/>}
    {world==='jelly'&&<group position={[length-2,5.65,1.03]}>
      <mesh rotation-x={Math.PI/2}>
        <cylinderGeometry args={[1.05,1.56,2.2,32]}/>
        <meshPhysicalMaterial color="#e8415f" roughness={.18} clearcoat={1}/>
      </mesh>
      <Batch bits={Array.from({length:12},(_,i)=>{
        const a=i*Math.PI/6
        return [1.29*Math.cos(a),1.29*Math.sin(a),-.12,.41,.41,1.16,'#fb4664'] as Bit
      })}/>
      <mesh position-z={1.16} scale={[.82,.82,.27]}><sphereGeometry/><meshStandardMaterial color="#fff5da"/></mesh>
      <mesh position-z={1.58}><sphereGeometry args={[.3]}/><meshPhysicalMaterial color="#c8182e" clearcoat={1}/></mesh>
    </group>}
  </group>
}
