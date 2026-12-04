import { useCallback, useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Bookmark, Heart, MessageCircle, Repeat2, Users } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'
import { SiteFooter } from '@/components/eth/site-footer'

export const Route = createFileRoute('/feed')({ head: () => ({ meta: [{ title: 'Following · ETH' }] }), component: FeedPage })
type Post = { id:string; body:string; mediaAssetId:string|null; createdAt:number; username:string; displayName:string; avatarUrl:string|null; accent:string; reactions:number; comments:number; liked:number; bookmarked:number }
async function action(url:string, body:Record<string,unknown>) { const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}); const data=await response.json() as {error?:string}; if(!response.ok) throw new Error(data.error||'Action failed.') }
function FeedPage() {
  const [posts,setPosts]=useState<Post[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(''),[commenting,setCommenting]=useState<string|null>(null),[draft,setDraft]=useState('')
  const load=useCallback(async()=>{const r=await fetch('/api/platform?view=feed',{cache:'no-store'});const d=await r.json() as {posts?:Post[];error?:string};if(!r.ok)throw new Error(d.error||'Could not load your feed.');setPosts(d.posts??[])},[])
  useEffect(()=>{let live=true;load().catch(e=>{if(live)setError(e instanceof Error?e.message:'Could not load your feed.')}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[load])
  const run=async(id:string,kind:string)=>{if(busy)return;setBusy(id+kind);setError('');try{if(kind==='like')await action('/api/social',{action:'react',postId:id,reaction:'like'});else await action('/api/platform',{action:kind==='bookmark'?'bookmark_post':'repost_post',postId:id});await load()}catch(e){setError(e instanceof Error?e.message:'Action failed.')}finally{setBusy('')}}
  const comment=async(id:string)=>{if(!draft.trim())return;setBusy(id+'comment');try{await action('/api/social',{action:'comment',postId:id,body:draft.trim()});setDraft('');setCommenting(null);await load()}catch(e){setError(e instanceof Error?e.message:'Could not comment.')}finally{setBusy('')}}
  return <div className="flex min-h-svh flex-col"><SiteHeader/><main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-10 sm:px-6">
    <div className="flex items-end justify-between gap-4"><div><p className="font-mono text-[10px] uppercase tracking-[.2em] text-text-3">Your network</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Following</h1><p className="mt-1 text-sm text-text-3">Posts from people you follow, in chronological order.</p></div><Link to="/social" className="rounded-lg bg-foreground px-3 py-2 text-xs font-medium text-background">Create a post</Link></div>
    {error&&<p role="alert" className="rounded-lg border border-rose-400/20 p-3 text-sm text-rose-200">{error}</p>}
    {loading&&<div className="space-y-3">{[1,2,3].map(x=><div key={x} className="h-36 animate-pulse rounded-xl border border-border bg-white/[.025]"/>)}</div>}
    {!loading&&!error&&!posts.length&&<div className="rounded-xl border border-dashed border-border px-6 py-14 text-center"><Users className="mx-auto size-6 text-text-3"/><h2 className="mt-3 text-sm font-medium">Your feed is quiet</h2><p className="mt-1 text-xs text-text-3">Follow a few people and their posts will show up here.</p><Link to="/discover" className="mt-4 inline-flex text-xs underline underline-offset-4">Find people to follow</Link></div>}
    <div className="space-y-3">{posts.map(post=><article key={post.id} className="rounded-xl border border-border bg-white/[.02] p-4">
      <div className="flex items-center gap-3"><Link to="/$username" params={{username:post.username}}>{post.avatarUrl?<img src={post.avatarUrl} alt="" className="size-10 rounded-full object-cover"/>:<span className="grid size-10 place-items-center rounded-full bg-white/5" style={{color:post.accent}}>{post.displayName.slice(0,1).toUpperCase()}</span>}</Link><div className="min-w-0 flex-1"><Link to="/$username" params={{username:post.username}} className="block truncate text-sm font-medium">{post.displayName}</Link><p className="text-[11px] text-text-3">@{post.username} · {new Date(post.createdAt).toLocaleString()}</p></div></div>
      {post.body&&<p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed">{post.body}</p>}
      {post.mediaAssetId&&<img src={'/api/media/'+post.mediaAssetId} alt="Post attachment" loading="lazy" className="mt-3 max-h-[520px] w-full rounded-lg border border-border object-contain"/>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
        <button disabled={!!busy} onClick={()=>void run(post.id,'like')} className={'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs '+(post.liked?'text-rose-300':'text-text-2 hover:text-foreground')}><Heart className="size-3.5"/>{post.reactions}</button>
        <button onClick={()=>setCommenting(commenting===post.id?null:post.id)} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-text-2 hover:text-foreground"><MessageCircle className="size-3.5"/>{post.comments}</button>
        <button disabled={!!busy} onClick={()=>void run(post.id,'repost')} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-text-2 hover:text-foreground"><Repeat2 className="size-3.5"/>Repost</button>
        <button disabled={!!busy} onClick={()=>void run(post.id,'bookmark')} className={'ml-auto inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs '+(post.bookmarked?'text-[#9eafff]':'text-text-2 hover:text-foreground')}><Bookmark className="size-3.5"/>{post.bookmarked?'Saved':'Save'}</button>
      </div>
      {commenting===post.id&&<div className="mt-3 flex gap-2"><input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void comment(post.id)}} maxLength={500} placeholder="Write a reply…" className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-xs outline-none focus:border-white/30"/><button disabled={!draft.trim()||!!busy} onClick={()=>void comment(post.id)} className="rounded-md bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40">Reply</button></div>}
    </article>)}</div>
  </main><SiteFooter/></div>
}
