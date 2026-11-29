import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { ProfileBackdrop, ProfileView } from '@/components/eth/profile'
import type { Member } from '@/lib/fixtures'
export const Route=createFileRoute('/profile/')({component:ProfileHome})
function ProfileHome(){const[username,setUsername]=useState('');useEffect(()=>{api<{account:{username:string}}>('/api/auth/me').then(x=>setUsername(x.account.username)).catch(()=>{})},[]);if(username)location.replace('/profile/edit');return <main className="grid min-h-svh place-items-center text-sm text-text-2">Opening profile studio…</main>}
