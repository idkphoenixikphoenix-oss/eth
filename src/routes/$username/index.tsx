import { createFileRoute, notFound } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ProfileBackdrop, ProfileTopBar, ProfileView } from '@/components/eth/profile'
import type { Member } from '@/lib/fixtures'
import { profileUrl } from '@/lib/fixtures'
import { api } from '@/lib/api'

export const Route = createFileRoute('/$username/')({
  head: () => ({ meta: [{ title: 'ETH profile' }] }),
  component: ProfilePage,
})
type PublicResponse = { profile: { id:string; username:string; display_name:string; description:string; status:string; accent:string; layout:string; background_url:string|null; visibility:'public'|'unlisted'; created_at:string }; links:Array<{platform:string;label:string;url:string}>; projects:Array<{id:string;title:string;description:string;thumbnail_key:string|null;url:string|null}>; badges:Array<{id:string}> }
function ProfilePage() {
  const { username }=Route.useParams(); const [member,setMember]=useState<Member|null>(null);const [error,setError]=useState(false)
  useEffect(()=>{api<PublicResponse>(`/api/profiles/${encodeURIComponent(username)}`).then(data=>{const p=data.profile;setMember({id:p.id,username:p.username,displayName:p.display_name,title:undefined,bio:p.description,status:p.status||undefined,accent:p.accent,layout:(['default','minimal','portfolio'].includes(p.layout)?p.layout:'default') as Member['layout'],background:p.background_url||undefined,badges:data.badges.map(b=>b.id),category:'',joined:p.created_at,visibility:p.visibility,links:data.links.map((x,i)=>({id:String(i),platform:x.platform,title:x.label,url:x.url})),skills:[],projects:data.projects.map((x,i)=>({id:x.id,slug:x.id,title:x.title,summary:x.description,category:'Other',status:'Active',technologies:[],image:x.thumbnail_key?`/media/${encodeURIComponent(x.thumbnail_key)}`:'',url:x.url||undefined})),stats:{views:0,likes:0,dislikes:0},email:'',account:'active',invitedBy:''})}).catch(()=>setError(true))},[username])
  if(error) throw notFound()
  if(!member) return <main className="grid min-h-svh place-items-center text-sm text-text-2">Loading profile…</main>
  return <div className="relative isolate min-h-svh"><ProfileBackdrop m={member}/><ProfileTopBar m={member}/><main><ProfileView m={member}/></main><link rel="canonical" href={profileUrl(member.username)}/></div>
}
