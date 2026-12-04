import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Bookmark, Camera, ChevronLeft, ChevronRight, Heart, ImagePlus, MessageCircle, MoreHorizontal, Plus, Repeat2, Send, ShieldBan, Sparkles, Trash2, X } from 'lucide-react'
import { SiteHeader } from '@/components/eth/site-header'

export const Route = createFileRoute('/social')({ head: () => ({ meta: [{ title: 'Social · ETH' }] }), component: SocialPage })

type Person = { id?: string; accountId?: string; username: string; displayName: string; avatarUrl: string | null; accent: string }
type Story = Person & { id: string; caption: string; mediaAssetId: string; createdAt: number; expiresAt: number; views: number; viewed: number }
type Post = Person & { id: string; body: string; mediaAssetId: string | null; mediaContentType?: string | null; createdAt: number; likes: number; comments: number; reposts: number; liked: number; bookmarked: number; reposted: number }
type InboxItem = Person & { conversationId: string; updatedAt: number; lastMessage: string | null; lastMediaAssetId: string | null; lastMessageAt: number | null; lastSenderId: string | null; unread: number; title?: string | null; isGroup?: number; participantCount?: number; pinnedAt?: number | null; mutedUntil?: number | null; requestStatus?: string | null; requestSenderId?: string | null; requestRecipientId?: string | null }
type Message = { id: string; body: string; mediaAssetId: string | null; mediaContentType?: string | null; createdAt: number; senderId: string; senderUsername: string; senderDisplayName?: string; senderAvatarUrl?: string | null; mine: number; editedAt?: number | null; myReaction?: string | null; parentId?: string | null; pinnedAt?: number | null; forwardedFromId?: string | null }
type Comment = { id: string; body: string; createdAt: number; username: string; displayName: string; avatarUrl: string | null }
type Home = { me: Person; stories: Story[]; posts: Post[]; inbox: InboxItem[]; followingCount: number }
type Highlight = { id: string; title: string; coverAssetId: string | null; createdAt: number; items: { id: string; mediaAssetId: string; caption: string; originalCreatedAt: number }[] }
type HighlightStory = { id: string; mediaAssetId: string; caption: string; createdAt: number }

async function uploadImage(file: File, category = 'social') {
  const form = new FormData()
  form.set('file', file)
  form.set('category', category)
  const response = await fetch('/api/member/media', { method: 'POST', body: form })
  const data = await response.json() as { url?: string; id?: string; error?: string }
  if (!response.ok || !data.id) throw new Error(data.error || 'Image upload failed.')
  return data.id
}
async function socialAction(payload: Record<string, unknown>) {
  const response = await fetch('/api/social', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  const data = await response.json() as { error?: string; [key: string]: unknown }
  if (!response.ok) throw new Error(data.error || 'Something went wrong.')
  return data
}
async function platformAction(payload: Record<string, unknown>) {
  const response = await fetch('/api/platform', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
  const data = await response.json() as { error?: string; [key: string]: unknown }
  if (!response.ok) throw new Error(data.error || 'Something went wrong.')
  return data
}
function avatar(person: Person, size = 'size-10') {
  return person.avatarUrl
    ? <img src={person.avatarUrl} alt="" className={size + ' shrink-0 rounded-full border border-white/10 object-cover'} />
    : <span className={size + ' grid shrink-0 place-items-center rounded-full border border-white/10 bg-white/[.06] text-sm font-semibold'} style={{ color: person.accent }}>{person.displayName.slice(0, 1).toUpperCase()}</span>
}
function mediaUrl(id: string | null | undefined) { return id ? '/api/media/' + id : '' }
function timeAgo(value: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - value) / 1000))
  if (seconds < 60) return 'now'
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm'
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h'
  return Math.floor(seconds / 86400) + 'd'
}

function SocialPage() {
  const [home, setHome] = useState<Home | null>(null)
  const [highlights, setHighlights] = useState<Highlight[]>([])
  const [highlightStories, setHighlightStories] = useState<HighlightStory[]>([])
  const [highlightTitle, setHighlightTitle] = useState('')
  const [selectedHighlightStories, setSelectedHighlightStories] = useState<string[]>([])
  const [highlightManagerOpen, setHighlightManagerOpen] = useState(false)
  const [highlightBusy, setHighlightBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'feed' | 'messages'>('feed')
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'pinned' | 'groups'>('all')
  const [conversation, setConversation] = useState<InboxItem | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [messageDraft, setMessageDraft] = useState('')
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [forwardingMessageId, setForwardingMessageId] = useState<string | null>(null)
  const [forwardTarget, setForwardTarget] = useState('')
  const [mediaGalleryOpen, setMediaGalleryOpen] = useState(false)
  const [clockNow, setClockNow] = useState(0)
  useEffect(() => { const timer = window.setInterval(() => setClockNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const [busy, setBusy] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [groupTitle, setGroupTitle] = useState('')
  const [groupMembers, setGroupMembers] = useState('')
  const [participants, setParticipants] = useState<Array<Person & { role?: string; id: string; typingUntil?: number | null }>>([])
  const [conversationMeta, setConversationMeta] = useState<{ title: string | null; participantCount: number; isGroup: number; role: string; mutedUntil?: number | null; requestStatus?: string | null; requestSenderId?: string | null; requestRecipientId?: string | null } | null>(null)
  const [postDraft, setPostDraft] = useState('')
  const [postFile, setPostFile] = useState<File | null>(null)
  const [storyFile, setStoryFile] = useState<File | null>(null)
  const [storyCaption, setStoryCaption] = useState('')
  const [storyAudience, setStoryAudience] = useState<'public' | 'close_friends'>('public')
  const [storyIndex, setStoryIndex] = useState<number | null>(null)
  const [commentPost, setCommentPost] = useState<string | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [commentDraft, setCommentDraft] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const filteredInbox = useMemo(() => (home?.inbox ?? []).filter(item => inboxFilter === 'unread' ? Number(item.unread) > 0 : inboxFilter === 'pinned' ? Boolean(item.pinnedAt) : inboxFilter === 'groups' ? Boolean(item.isGroup ?? Number(item.participantCount ?? 2) > 2) : true), [home?.inbox, inboxFilter])
  const messageEnd = useRef<HTMLDivElement>(null)
  const typingSentAt = useRef(0)
  const postInput = useRef<HTMLInputElement>(null)
  const storyInput = useRef<HTMLInputElement>(null)
  const messageInput = useRef<HTMLInputElement>(null)

  const loadHome = useCallback(async () => {
    const response = await fetch('/api/social?view=home', { cache: 'no-store' })
    const data = await response.json() as Home & { error?: string }
    if (!response.ok) throw new Error(data.error || 'Could not load Social.')
    setHome(data)
  }, [])

  const loadHighlights = useCallback(async () => {
    const response = await fetch('/api/platform?view=highlights', { cache: 'no-store' })
    const data = await response.json() as { highlights?: Highlight[]; stories?: HighlightStory[]; error?: string }
    if (!response.ok) throw new Error(data.error || 'Could not load story highlights.')
    setHighlights(data.highlights ?? [])
    setHighlightStories(data.stories ?? [])
  }, [])

  useEffect(() => {
    let active = true
    const initial = window.setTimeout(() => {
      void Promise.all([loadHome(), loadHighlights()])
        .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load Social.') })
        .finally(() => { if (active) setLoading(false) })
    }, 0)
    const timer = window.setInterval(() => { if (active) void loadHome().catch(() => undefined) }, 20000)
    return () => { active = false; window.clearTimeout(initial); window.clearInterval(timer) }
  }, [loadHome, loadHighlights])

  const loadMessages = useCallback(async (id: string) => {
    const response = await fetch('/api/social?view=messages&conversationId=' + encodeURIComponent(id), { cache: 'no-store' })
    const data = await response.json() as { messages?: Message[]; participants?: Array<Person & { id: string; role?: string }>; conversation?: { title: string | null; isGroup: number; participantCount: number; role: string; mutedUntil?: number | null; requestStatus?: string | null; requestSenderId?: string | null; requestRecipientId?: string | null }; error?: string }
    if (!response.ok) throw new Error(data.error || 'Could not load messages.')
    setMessages(data.messages ?? [])
    setParticipants(data.participants ?? [])
    setConversationMeta(data.conversation ?? null)
    void socialAction({ action: 'mark_read', conversationId: id }).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!conversation) return
    let active = true
    const refresh = () => { if (active) void loadMessages(conversation.conversationId).catch(cause => setNotice(cause instanceof Error ? cause.message : 'Message refresh failed.')) }
    refresh()
    const timer = window.setInterval(refresh, 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [conversation, loadMessages])

  useEffect(() => { messageEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages.length, conversation?.conversationId])

  const storiesByPerson = useMemo(() => {
    const map = new Map<string, Story[]>()
    for (const story of home?.stories ?? []) {
      const list = map.get(story.accountId ?? story.username) ?? []
      list.push(story)
      map.set(story.accountId ?? story.username, list)
    }
    return [...map.values()]
  }, [home?.stories])

  const showError = (cause: unknown) => setNotice(cause instanceof Error ? cause.message : 'Something went wrong.')
  const createHighlight = async () => {
    if (highlightBusy || !highlightTitle.trim() || selectedHighlightStories.length === 0) return
    setHighlightBusy(true)
    try { await platformAction({ action: 'create_highlight', title: highlightTitle.trim(), storyIds: selectedHighlightStories }); setHighlightTitle(''); setSelectedHighlightStories([]); setHighlightManagerOpen(false); await loadHighlights(); setNotice('Story highlight created.') }
    catch (cause) { showError(cause) } finally { setHighlightBusy(false) }
  }
  const deleteHighlight = async (highlightId: string) => {
    if (highlightBusy) return
    setHighlightBusy(true)
    try { await platformAction({ action: 'delete_highlight', highlightId }); await loadHighlights(); setNotice('Highlight deleted.') }
    catch (cause) { showError(cause) } finally { setHighlightBusy(false) }
  }
  const startConversation = async () => {
    if (!newUsername.trim() || busy) return
    setBusy(true); setNotice('')
    try {
      const data = await socialAction({ action: 'start_conversation', username: newUsername.trim() }) as { conversationId: string; request?: boolean }
      await loadHome()
      const item = home?.inbox.find(row => row.conversationId === data.conversationId)
      setConversation(item ?? { conversationId: data.conversationId, username: newUsername.replace(/^@/, ''), displayName: newUsername.replace(/^@/, ''), avatarUrl: null, accent: '#758DEB', updatedAt: Date.now(), lastMessage: null, lastMediaAssetId: null, lastMessageAt: null, lastSenderId: null, unread: 0 })
      setNewUsername('')
      if (data.request) setNotice('Message request sent. You can send one introduction while it is pending.')
      setTab('messages')
    } catch (cause) { showError(cause) } finally { setBusy(false) }
  }
  const createGroup = async () => {
    const usernames = groupMembers.split(/[,\s]+/).map(value => value.trim()).filter(Boolean)
    if (busy || groupTitle.trim().length < 2 || usernames.length < 2) { setNotice('Give the group a name and add at least two usernames.'); return }
    setBusy(true); setNotice('')
    try {
      const data = await socialAction({ action: 'create_group', title: groupTitle.trim(), usernames }) as { conversationId: string }
      await loadHome()
      setConversation({ conversationId: data.conversationId, username: '', displayName: groupTitle.trim(), title: groupTitle.trim(), participantCount: usernames.length + 1, isGroup: 1, avatarUrl: null, accent: '#758DEB', updatedAt: Date.now(), lastMessage: null, lastMediaAssetId: null, lastMessageAt: null, lastSenderId: null, unread: 0 })
      setMessages([]); setTab('messages'); setGroupTitle(''); setGroupMembers('')
      await loadMessages(data.conversationId)
    } catch (cause) { showError(cause) } finally { setBusy(false) }
  }
  const groupAction = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!conversation) return
    try {
      await socialAction({ action, conversationId: conversation.conversationId, ...extra })
      if (action === 'leave_group' || action === 'archive_conversation') { setConversation(null); setMessages([]); setParticipants([]); setConversationMeta(null) }
      await loadHome()
      if (conversation && action !== 'leave_group' && action !== 'archive_conversation') await loadMessages(conversation.conversationId)
    } catch (cause) { showError(cause) }
  }
  const sendMessage = async (file?: File) => {
    if (!conversation || busy || (!messageDraft.trim() && !file)) return
    setBusy(true); setNotice('')
    try {
      const mediaAssetId = file ? await uploadImage(file, 'social_message') : null
      await socialAction({ action: 'send_message', conversationId: conversation.conversationId, body: messageDraft.trim(), mediaAssetId, parentId: replyingTo })
      setMessageDraft(''); setReplyingTo(null)
      await loadMessages(conversation.conversationId)
      await loadHome()
    } catch (cause) { showError(cause) } finally { setBusy(false) }
  }
  const respondToMessageRequest = async (decision: 'accept' | 'decline') => { if (!conversation) return; try { await socialAction({ action: decision === 'accept' ? 'accept_message_request' : 'decline_message_request', conversationId: conversation.conversationId }); if (decision === 'decline') { setConversation(null); setMessages([]) } else await loadMessages(conversation.conversationId); await loadHome(); setNotice(decision === 'accept' ? 'Message request accepted.' : 'Message request declined.') } catch (cause) { showError(cause) } }
  const pinMessage = async (messageId: string) => { if (!conversation) return; try { await socialAction({ action: 'pin_message', messageId }); await loadMessages(conversation.conversationId) } catch (cause) { showError(cause) } }
  const forwardMessage = async (messageId: string) => { if (!forwardTarget) return; try { await socialAction({ action: 'forward_message', messageId, targetConversationId: forwardTarget }); setForwardingMessageId(null); setForwardTarget(''); setNotice('Message forwarded.'); await loadHome() } catch (cause) { showError(cause) } }
  const createPost = async () => {
    if (busy || (!postDraft.trim() && !postFile)) return
    setBusy(true); setNotice('')
    try {
      const mediaAssetId = postFile ? await uploadImage(postFile) : null
      await socialAction({ action: 'create_post', body: postDraft.trim(), mediaAssetId })
      setPostDraft(''); setPostFile(null)
      if (postInput.current) postInput.current.value = ''
      await loadHome()
    } catch (cause) { showError(cause) } finally { setBusy(false) }
  }
  const createStory = async () => {
    if (!storyFile || busy) return
    setBusy(true); setNotice('')
    try {
      const mediaAssetId = await uploadImage(storyFile)
      await socialAction({ action: 'create_story', body: storyCaption.trim(), mediaAssetId, audience: storyAudience })
      setStoryFile(null); setStoryCaption(''); setStoryAudience('public')
      if (storyInput.current) storyInput.current.value = ''
      await loadHome()
    } catch (cause) { showError(cause) } finally { setBusy(false) }
  }
  const openComments = async (postId: string) => {
    setCommentPost(postId); setComments([])
    try {
      const response = await fetch('/api/social?view=comments&postId=' + encodeURIComponent(postId), { cache: 'no-store' })
      const data = await response.json() as { comments?: Comment[]; error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not load comments.')
      setComments(data.comments ?? [])
    } catch (cause) { showError(cause) }
  }
  const addComment = async () => {
    if (!commentPost || !commentDraft.trim() || commentBusy) return
    setCommentBusy(true)
    try {
      await socialAction({ action: 'comment', postId: commentPost, body: commentDraft.trim() })
      setCommentDraft('')
      await openComments(commentPost)
      await loadHome()
    } catch (cause) { showError(cause) } finally { setCommentBusy(false) }
  }

  if (loading) return <main className="min-h-svh bg-black"><SiteHeader /><div className="mx-auto max-w-6xl px-5 py-20 text-sm text-white/45">Opening your corner of ETH…</div></main>
  if (error) return <main className="min-h-svh bg-black"><SiteHeader /><div className="mx-auto max-w-lg px-5 py-24 text-center"><div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl border border-white/10 bg-white/[.04]"><Sparkles className="size-6" /></div><h1 className="text-2xl font-bold">Social starts with you.</h1><p className="mt-2 text-sm text-white/45">{error}</p><Link to="/login" className="mt-6 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Sign in to ETH</Link></div></main>
  if (!home) return <main className="min-h-svh bg-black"><SiteHeader /><div className="mx-auto max-w-lg px-5 py-24 text-center"><h1 className="text-2xl font-bold">Social couldn't load.</h1><p className="mt-2 text-sm text-white/45">Try refreshing the page.</p><button onClick={() => window.location.reload()} className="mt-6 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Refresh</button></div></main>

  const activeStory = storyIndex === null ? null : storiesByPerson[storyIndex]?.[0]
  const currentStories = storyIndex === null ? [] : storiesByPerson[storyIndex] ?? []
  const isGroupConversation = conversation ? Boolean(conversationMeta?.isGroup ?? conversation.isGroup ?? (Number(conversationMeta?.participantCount ?? conversation.participantCount ?? 2) > 2)) : false
  const storyStep = (direction: number) => {
    if (storyIndex === null) return
    const next = storyIndex + direction
    if (next < 0) { setStoryIndex(null); return }
    if (next >= storiesByPerson.length) { setStoryIndex(null); return }
    setStoryIndex(next)
  }

  return (
    <main className="min-h-svh bg-[#050505] text-white">
      <SiteHeader />
      <div className="mx-auto grid w-full max-w-[1440px] gap-6 px-4 pb-16 pt-7 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)_320px] lg:px-8">
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-5">
            <div className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
              <div className="flex items-center gap-3">{avatar(home.me, 'size-11')}<div className="min-w-0"><p className="truncate text-sm font-semibold">{home.me.displayName}</p><p className="truncate text-xs text-white/40">@{home.me.username}</p></div></div>
              <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-white/[.04] p-3"><p className="text-lg font-bold">{home.followingCount}</p><p className="text-[10px] uppercase tracking-wider text-white/35">Following</p></div><div className="rounded-xl bg-white/[.04] p-3"><p className="text-lg font-bold">{home.posts.filter(p => p.username === home.me.username).length}</p><p className="text-[10px] uppercase tracking-wider text-white/35">Your posts</p></div></div>
            </div>
            <nav className="space-y-1">
              <button onClick={() => setTab('feed')} className={'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ' + (tab === 'feed' ? 'bg-white text-black font-semibold' : 'text-white/55 hover:bg-white/[.05] hover:text-white')}><Sparkles className="size-4" /> Home feed</button>
              <button onClick={() => setTab('messages')} className={'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition ' + (tab === 'messages' ? 'bg-white text-black font-semibold' : 'text-white/55 hover:bg-white/[.05] hover:text-white')}><MessageCircle className="size-4" /> Messages <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{home.inbox.reduce((n, item) => n + Number(item.unread || 0), 0)}</span></button>
              <Link to="/saved" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/55 transition hover:bg-white/[.05] hover:text-white"><Bookmark className="size-4" /> Saved posts</Link>
              <Link to="/members" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/55 transition hover:bg-white/[.05] hover:text-white"><ArrowUpRight className="size-4" /> Discover members</Link>
            </nav>
            <div className="rounded-2xl border border-white/[.07] p-4"><p className="text-xs font-semibold">Your space. Your people.</p><p className="mt-1 text-xs leading-5 text-white/35">Share what you're making, catch up, and keep the good conversations close.</p></div>
          </div>
        </aside>

        <section className="min-w-0 space-y-5">
          <div className="flex items-end justify-between gap-3"><div><p className="font-mono text-[10px] uppercase tracking-[.25em] text-white/35">ETH / SOCIAL</p><h1 className="mt-1 text-3xl font-extrabold tracking-[-.06em] sm:text-4xl">Your people<span className="text-white/30">.</span></h1><p className="mt-1 text-sm text-white/40">A little corner of the internet that's yours.</p></div><div className="flex gap-1 rounded-full border border-white/10 bg-white/[.03] p-1 lg:hidden"><button onClick={() => setTab('feed')} className={'rounded-full px-3 py-1.5 text-xs ' + (tab === 'feed' ? 'bg-white text-black' : 'text-white/55')}>Feed</button><button onClick={() => setTab('messages')} className={'rounded-full px-3 py-1.5 text-xs ' + (tab === 'messages' ? 'bg-white text-black' : 'text-white/55')}>DMs</button><Link to="/saved" aria-label="Saved posts" className="grid size-8 place-items-center rounded-full border border-white/10 text-white/65"><Bookmark className="size-3.5" /></Link></div></div>

          <div className="rounded-2xl border border-white/[.09] bg-white/[.025] p-4">
            <div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-semibold">Stories</p><p className="text-[11px] text-white/35">The little moments · gone in 24 hours</p></div><span className="font-mono text-[10px] text-white/30">{home.stories.length} LIVE</span></div>
            <div className="flex gap-4 overflow-x-auto pb-1">
              <button onClick={() => storyInput.current?.click()} className="group flex w-[66px] shrink-0 flex-col items-center gap-2 text-center"><span className="relative grid size-[58px] place-items-center rounded-full border border-dashed border-white/30 bg-white/[.04] transition group-hover:bg-white/[.1]"><Plus className="size-5" /><span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-white text-black"><Camera className="size-3" /></span></span><span className="w-full truncate text-[10px] text-white/65">Your story</span></button>
              {storiesByPerson.map((group, index) => { const first = group[0]; return <button key={first.accountId ?? first.username} onClick={() => { setStoryIndex(index); void socialAction({ action: 'view_story', storyId: first.id }).catch(() => undefined) }} className="group flex w-[66px] shrink-0 flex-col items-center gap-2 text-center"><span className="rounded-full bg-gradient-to-tr from-fuchsia-500 via-orange-400 to-amber-300 p-[2px]"><span className="block rounded-full bg-black p-[2px]">{avatar(first, 'size-[54px]')}</span></span><span className="w-full truncate text-[10px] text-white/65">{first.username === home.me.username ? 'You' : first.displayName}</span></button> })}
            </div>
            <input ref={storyInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="hidden" onChange={event => setStoryFile(event.target.files?.[0] ?? null)} />
            {storyFile && <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-white/[.04] p-3"><span className="min-w-0 flex-1 truncate text-xs">{storyFile.name}</span><input value={storyCaption} onChange={event => setStoryCaption(event.target.value)} maxLength={180} placeholder="Add a caption…" className="min-w-[120px] flex-1 rounded-lg border border-white/10 bg-black px-3 py-2 text-xs outline-none" /><select value={storyAudience} onChange={event => setStoryAudience(event.target.value as 'public' | 'close_friends')} aria-label="Story audience" className="h-8 rounded-lg border border-white/10 bg-black px-2 text-[10px]"><option value="public">Everyone</option><option value="close_friends">Close Friends</option></select><button disabled={busy} onClick={() => void createStory()} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-black disabled:opacity-40">{busy ? 'Posting…' : 'Share story'}</button><button onClick={() => setStoryFile(null)} aria-label="Cancel story"><X className="size-4" /></button></div>}
          </div>

          <section className="rounded-2xl border border-white/[.09] bg-white/[.025] p-4">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Story highlights</p><p className="mt-1 text-[11px] text-white/35">Keep your favorite public stories on your profile.</p></div><button onClick={() => setHighlightManagerOpen(value => !value)} className="rounded-full border border-white/15 px-3 py-2 text-[11px] text-white/70 hover:bg-white/[.06]">{highlightManagerOpen ? 'Close' : '＋ New highlight'}</button></div>
  {highlights.length > 0 && <div className="mt-4 flex gap-3 overflow-x-auto pb-1">{highlights.map(highlight => <div key={highlight.id} className="w-24 shrink-0"><div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10 bg-white/[.04]">{highlight.coverAssetId && <img src={mediaUrl(highlight.coverAssetId)} alt="" className="size-full object-cover" loading="lazy" />}<button onClick={() => void deleteHighlight(highlight.id)} disabled={highlightBusy} aria-label={'Delete ' + highlight.title} className="absolute right-1 top-1 rounded-full bg-black/70 p-1.5 text-white/75"><Trash2 className="size-3" /></button></div><p className="mt-1.5 truncate text-[11px] font-medium">{highlight.title}</p><p className="text-[10px] text-white/35">{highlight.items.length} stories</p></div>)}</div>}
  {highlights.length === 0 && !highlightManagerOpen && <p className="mt-4 text-xs text-white/35">Your profile highlights will appear here.</p>}
  {highlightManagerOpen && <div className="mt-4 space-y-3 border-t border-white/[.08] pt-4"><input value={highlightTitle} onChange={event => setHighlightTitle(event.target.value)} maxLength={40} placeholder="Highlight name" className="h-10 w-full rounded-lg border border-white/10 bg-black px-3 text-xs outline-none" /><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{highlightStories.map(story => <label key={story.id} className={'flex cursor-pointer items-center gap-2 rounded-lg border p-2 ' + (selectedHighlightStories.includes(story.id) ? 'border-white/35 bg-white/[.08]' : 'border-white/10 bg-black/30')}><input type="checkbox" checked={selectedHighlightStories.includes(story.id)} onChange={event => setSelectedHighlightStories(current => event.target.checked ? [...current, story.id].slice(0,20) : current.filter(id => id !== story.id))} className="accent-white" /><img src={mediaUrl(story.mediaAssetId)} alt="" className="size-10 rounded-md object-cover" /><span className="min-w-0 truncate text-[10px] text-white/65">{story.caption || new Date(story.createdAt).toLocaleDateString()}</span></label>)}</div>{highlightStories.length === 0 && <p className="text-xs text-white/35">Share a public story first. Expired stories cannot be added to highlights.</p>}<div className="flex items-center justify-between gap-3"><p className="text-[10px] text-white/35">{selectedHighlightStories.length}/20 selected</p><button onClick={() => void createHighlight()} disabled={highlightBusy || !highlightTitle.trim() || selectedHighlightStories.length === 0} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-40">{highlightBusy ? 'Saving…' : 'Create highlight'}</button></div></div>}
</section>

           {tab === 'feed' ? <div className="space-y-4">
            <div className="rounded-2xl border border-white/[.09] bg-white/[.025] p-4">
              <div className="flex gap-3">{avatar(home.me)}<div className="min-w-0 flex-1"><textarea value={postDraft} onChange={event => setPostDraft(event.target.value)} maxLength={2000} rows={2} placeholder="What's happening in your world?" className="w-full resize-none bg-transparent py-2 text-sm outline-none placeholder:text-white/30" /><div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[.07] pt-3"><div className="flex items-center gap-2"><button onClick={() => postInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-white/45 hover:bg-white/[.06] hover:text-white"><ImagePlus className="size-4" /> Photo / video</button>{postFile && <span className="max-w-40 truncate text-[10px] text-white/40">{postFile.name}</span>}</div><button disabled={busy || (!postDraft.trim() && !postFile)} onClick={() => void createPost()} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/85 disabled:opacity-35">{busy ? 'Sharing…' : 'Share post'}</button></div></div></div>
              <input ref={postInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm" className="hidden" onChange={event => setPostFile(event.target.files?.[0] ?? null)} />
            </div>
            {home.posts.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 px-6 py-16 text-center"><div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-white/[.05]"><Sparkles className="size-5 text-white/55" /></div><h2 className="text-base font-semibold">It's quiet in here.</h2><p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-white/40">Be the first to share a photo, a thought, or what you're working on.</p></div>}
            {home.posts.map(post => <article key={post.id} className="overflow-hidden rounded-2xl border border-white/[.09] bg-white/[.025]">
              <div className="flex items-center gap-3 p-4">{avatar(post)}<div className="min-w-0 flex-1"><Link to="/$username" params={{ username: post.username }} className="text-sm font-semibold hover:underline">{post.displayName}</Link><p className="text-[11px] text-white/35">@{post.username} · {timeAgo(post.createdAt)}</p></div><button aria-label="More post actions" onClick={() => { if (confirm('Block @' + post.username + '? They will no longer appear in your Social feed or messages.')) void socialAction({ action: 'block', username: post.username }).then(loadHome).catch(showError) }} className="rounded-lg p-2 text-white/35 hover:bg-white/[.06] hover:text-white"><MoreHorizontal className="size-4" /></button></div>
              {post.body && <p className="whitespace-pre-wrap px-4 pb-4 text-sm leading-6 text-white/85">{post.body}</p>}
              {post.mediaAssetId && (post.mediaContentType?.startsWith('video/') ? <video controls preload="metadata" src={mediaUrl(post.mediaAssetId)} className="max-h-[620px] w-full bg-black" /> : <img src={mediaUrl(post.mediaAssetId)} alt="Post attachment" loading="lazy" className="max-h-[620px] w-full bg-black object-contain" />)}
              <div className="flex flex-wrap items-center gap-4 border-t border-white/[.07] px-4 py-3"><button onClick={() => void socialAction({ action: 'react', postId: post.id, reaction: 'like' }).then(loadHome).catch(showError)} className={'inline-flex items-center gap-1.5 text-xs transition ' + (post.liked ? 'text-rose-300' : 'text-white/45 hover:text-white')}><Heart className={'size-4 ' + (post.liked ? 'fill-current' : '')} /> {post.likes}</button><button onClick={() => void openComments(post.id)} className="inline-flex items-center gap-1.5 text-xs text-white/45 hover:text-white"><MessageCircle className="size-4" /> {post.comments} comments</button><button onClick={() => void platformAction({ action: post.bookmarked ? 'remove_bookmark' : 'bookmark_post', postId: post.id }).then(loadHome).catch(showError)} aria-pressed={Boolean(post.bookmarked)} className={'inline-flex items-center gap-1.5 text-xs transition ' + (post.bookmarked ? 'text-amber-200' : 'text-white/45 hover:text-white')}><Bookmark className={'size-4 ' + (post.bookmarked ? 'fill-current' : '')} /> {post.bookmarked ? 'Saved' : 'Save'}</button><button onClick={() => void platformAction({ action: post.reposted ? 'remove_repost' : 'repost_post', postId: post.id }).then(loadHome).catch(showError)} aria-pressed={Boolean(post.reposted)} className={'inline-flex items-center gap-1.5 text-xs transition ' + (post.reposted ? 'text-emerald-200' : 'text-white/45 hover:text-white')}><Repeat2 className="size-4" /> {post.reposts || 0}</button><span className="ml-auto text-[10px] text-white/25">ETH SOCIAL</span></div>
              {commentPost === post.id && <div className="border-t border-white/[.07] p-4"><div className="mb-3 flex items-center justify-between"><p className="text-xs font-semibold">Conversation</p><button onClick={() => setCommentPost(null)} aria-label="Close comments"><X className="size-4 text-white/40" /></button></div><div className="max-h-48 space-y-3 overflow-y-auto">{comments.map(comment => <div key={comment.id} className="flex gap-2">{comment.avatarUrl ? <img src={comment.avatarUrl} alt="" className="size-7 rounded-full object-cover" /> : <span className="grid size-7 place-items-center rounded-full bg-white/10 text-[10px]">{comment.displayName.slice(0,1)}</span>}<div className="min-w-0 flex-1 rounded-xl bg-white/[.04] px-3 py-2"><p className="text-[11px] font-semibold">{comment.displayName} <span className="font-normal text-white/35">@{comment.username}</span></p><p className="mt-1 whitespace-pre-wrap text-xs text-white/75">{comment.body}</p></div></div>)}{comments.length === 0 && <p className="text-xs text-white/35">Start the conversation.</p>}</div><div className="mt-3 flex gap-2"><input value={commentDraft} onChange={event => setCommentDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void addComment() }} maxLength={500} placeholder="Write a comment…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black px-3 py-2 text-xs outline-none" /><button disabled={commentBusy || !commentDraft.trim()} onClick={() => void addComment()} className="rounded-xl bg-white px-3 text-black disabled:opacity-40"><Send className="size-4" /></button></div></div>}
            </article>)}
          </div> : <div className="overflow-hidden rounded-2xl border border-white/[.09] bg-white/[.025]">
            <div className="border-b border-white/[.08] p-4"><button onClick={() => setConversation(null)} className="mb-3 inline-flex items-center gap-1 text-xs text-white/40 hover:text-white"><ArrowLeft className="size-3.5" /> All conversations</button><p className="text-lg font-bold">Messages</p><p className="text-xs text-white/35">Private conversations between ETH members.</p><div className="mt-3 flex gap-2"><input value={newUsername} onChange={event => setNewUsername(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void startConversation() }} placeholder="Direct message · username" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black px-3 py-2.5 text-xs outline-none" /><button onClick={() => void startConversation()} disabled={busy || !newUsername.trim()} className="rounded-xl bg-white px-3 text-black disabled:opacity-40"><Plus className="size-4" /></button></div><details className="mt-3 rounded-xl border border-white/[.08] bg-black/40 p-3"><summary className="cursor-pointer list-none text-xs font-semibold text-white/75">＋ Create a group chat</summary><div className="mt-3 space-y-2"><input value={groupTitle} onChange={event => setGroupTitle(event.target.value)} maxLength={50} placeholder="Group name" className="w-full rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-xs outline-none" /><textarea value={groupMembers} onChange={event => setGroupMembers(event.target.value)} rows={2} placeholder="Add at least 2 usernames · comma separated" className="w-full resize-none rounded-lg border border-white/10 bg-white/[.04] px-3 py-2 text-xs outline-none" /><div className="flex items-center justify-between gap-2"><p className="text-[10px] text-white/30">Up to 19 invited members · 50 total</p><button onClick={() => void createGroup()} disabled={busy || groupTitle.trim().length < 2 || groupMembers.trim().split(/[,,\s]+/).filter(Boolean).length < 2} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-black disabled:opacity-40">{busy ? 'Creating…' : 'Create group'}</button></div></div></details></div>
            {conversation ? (<div className="flex min-h-[540px] flex-col">
              <div className="border-b border-white/[.07] px-4 py-3"><div className="flex items-center gap-3">{avatar(conversation, 'size-9')}<div className="min-w-0 flex-1"><p className="text-sm font-semibold">{conversationMeta?.title || conversation.displayName}</p><p className="text-[11px] text-white/35">{isGroupConversation ? participants.length + ' members · ' + (conversationMeta?.role === 'admin' ? 'admin' : 'group chat') : '@' + conversation.username}{participants.some(member=>member.id!==home.me.id&&Number(member.typingUntil??0)>clockNow)?' · typing…':''}</p></div><button onClick={()=>setMediaGalleryOpen(value=>!value)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-white/55">Media</button>{!isGroupConversation && <><Link to="/$username" params={{ username: conversation.username }} className="rounded-lg p-2 text-white/40 hover:bg-white/[.05]"><ArrowUpRight className="size-4" /></Link><button title="Block member" onClick={() => { if (confirm('Block @' + conversation.username + '?')) void socialAction({ action: 'block', username: conversation.username }).then(() => { setConversation(null); setMessages([]); return loadHome() }).catch(showError) }} className="rounded-lg p-2 text-white/40 hover:bg-white/[.05]"><ShieldBan className="size-4" /></button></>}</div>{isGroupConversation && <><div className="mt-3 flex flex-wrap gap-2">{conversationMeta?.role === 'admin' && <button onClick={() => { const username = prompt('Username to add'); if (username) void groupAction('add_group_member', { username }) }} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-white/60 hover:bg-white/[.06]">＋ Add people</button>}{conversationMeta?.role === 'admin' && <button onClick={() => { const title = prompt('New group name', conversationMeta.title || conversation.displayName); if (title) void groupAction('rename_group', { title }) }} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-white/60 hover:bg-white/[.06]">Rename</button>}<button onClick={() => void groupAction('pin_conversation')} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-white/60 hover:bg-white/[.06]">Pin / unpin</button><button onClick={() => void groupAction('mute_conversation')} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-white/60 hover:bg-white/[.06]">Mute / unmute</button><button onClick={() => { if (confirm('Leave this group?')) void groupAction('leave_group') }} className="rounded-lg border border-rose-400/20 px-2.5 py-1.5 text-[10px] text-rose-200/70 hover:bg-rose-400/10">Leave group</button></div><div className="mt-3 flex flex-wrap gap-2">{participants.map(member => <span key={member.id} className="inline-flex items-center gap-1.5 rounded-full border border-white/[.08] bg-white/[.03] px-2 py-1 text-[10px] text-white/60">{member.displayName}{member.role === 'admin' && <span className="text-white/30">admin</span>}{conversationMeta?.role === 'admin' && member.role !== 'admin' && <button title={'Remove ' + member.displayName} onClick={() => { if (confirm('Remove ' + member.displayName + ' from the group?')) void groupAction('remove_group_member', { accountId: member.id }) }} className="text-rose-300/70 hover:text-rose-200">×</button>}</span>)}</div></>}</div>
              {mediaGalleryOpen&&<div className="border-b border-white/[.07] p-3"><p className="mb-2 text-[10px] uppercase tracking-wider text-white/35">Shared media</p><div className="grid grid-cols-4 gap-2 sm:grid-cols-6">{messages.filter(message=>message.mediaAssetId).map(message=><a key={message.id} href={mediaUrl(message.mediaAssetId!)} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-lg border border-white/10 bg-white/[.03]">{message.mediaContentType?.startsWith('audio/')?<span className="grid aspect-square place-items-center text-[10px] text-white/60">Audio</span>:message.mediaContentType?.startsWith('video/')?<video src={mediaUrl(message.mediaAssetId!)} className="aspect-square w-full object-cover" muted/>:<img src={mediaUrl(message.mediaAssetId!)} alt="Shared" className="aspect-square w-full object-cover"/>}</a>)}</div>{!messages.some(message=>message.mediaAssetId)&&<p className="text-xs text-white/35">No media shared yet.</p>}</div>}
              {conversationMeta?.requestStatus==='pending'&&<div className="border-b border-amber-200/15 bg-amber-100/[.025] px-4 py-3">{conversationMeta.requestRecipientId===home.me.id?<><p className="text-xs font-medium">Message request</p><p className="mt-1 text-[10px] text-white/45">This member wants to start a conversation. Accept before replying.</p><div className="mt-2 flex gap-2"><button onClick={()=>void respondToMessageRequest('accept')} className="rounded-md bg-white px-3 py-1.5 text-[10px] font-medium text-black">Accept</button><button onClick={()=>void respondToMessageRequest('decline')} className="rounded-md border border-white/15 px-3 py-1.5 text-[10px]">Decline</button></div></>:<p className="text-[10px] text-amber-100/80">Message request pending. You can send one introduction until they accept.</p>}</div>}
              <div className="flex-1 space-y-3 overflow-y-auto p-4">{messages.map(message => <div key={message.id} className={'flex ' + (message.mine ? 'justify-end' : 'justify-start')}><div className={'max-w-[82%] rounded-2xl px-3 py-2 ' + (message.mine ? 'rounded-br-md bg-white text-black' : 'rounded-bl-md bg-white/[.07] text-white')}>{isGroupConversation && !message.mine && <p className="mb-1 text-[10px] font-semibold text-white/55">{message.senderDisplayName || message.senderUsername}</p>}{message.forwardedFromId && <p className="mb-1 text-[9px] opacity-55">↗ Forwarded</p>}{message.parentId && <p className="mb-1 text-[9px] opacity-55">↳ Reply to a message</p>}{message.body && <p className="whitespace-pre-wrap text-sm leading-5">{message.body}</p>}{message.mediaAssetId && (message.mediaContentType?.startsWith('audio/') ? <audio controls preload="metadata" src={mediaUrl(message.mediaAssetId)} className="mt-2 max-w-full" /> : message.mediaContentType?.startsWith('video/') ? <video controls preload="metadata" src={mediaUrl(message.mediaAssetId)} className="mt-2 max-h-72 max-w-full rounded-xl" /> : <img src={mediaUrl(message.mediaAssetId)} alt="Message attachment" className="mt-1 max-h-72 rounded-xl object-contain" />)}<div className="mt-1 flex items-center justify-end gap-2">{message.pinnedAt && <span className="text-[9px] opacity-55">PINNED</span>}<span className={'text-[9px] ' + (message.mine ? 'text-black/40' : 'text-white/30')}>{timeAgo(message.createdAt)}{message.editedAt ? ' · edited' : ''}</span><button title="Reply to message" onClick={() => { setReplyingTo(message.id); setMessageDraft('@'+message.senderUsername+' ') }} className="text-[9px] opacity-55">Reply</button>{(!isGroupConversation || ['owner','admin','moderator'].includes(conversationMeta?.role ?? '')) && <button title={message.pinnedAt?'Unpin message':'Pin message'} onClick={() => void pinMessage(message.id)} className="text-[9px] opacity-55">{message.pinnedAt?'Unpin':'Pin'}</button>}<button title="Forward message" onClick={() => { setForwardingMessageId(forwardingMessageId===message.id?null:message.id); setForwardTarget('') }} className="text-[9px] opacity-55">Forward</button><button title="React with a heart" onClick={() => void socialAction({ action: 'react_message', messageId: message.id, reaction: '❤️' }).then(() => loadMessages(conversation.conversationId)).catch(showError)} className={'text-[10px] ' + (message.myReaction === '❤️' ? 'font-bold text-rose-400' : message.mine ? 'text-black/45' : 'text-white/35')}>{message.myReaction === '❤️' ? '♥' : '♡'}</button>{message.mine && <><button title="Edit message" onClick={() => { const body = prompt('Edit message', message.body); if (body?.trim()) void socialAction({ action: 'edit_message', messageId: message.id, body }).then(() => loadMessages(conversation.conversationId)).catch(showError) }} className="text-[9px] opacity-50">Edit</button><button title="Delete message" onClick={() => { if (confirm('Delete this message?')) void socialAction({ action: 'delete_message', messageId: message.id }).then(() => loadMessages(conversation.conversationId)).catch(showError) }} className="text-[9px] opacity-50">Delete</button></>}</div>{forwardingMessageId===message.id&&<div className="mt-2 flex gap-1"><select value={forwardTarget} onChange={e=>setForwardTarget(e.target.value)} className="max-w-40 rounded border border-white/10 bg-black px-2 py-1 text-[9px]"><option value="">Forward to…</option>{home.inbox.filter(item=>item.conversationId!==conversation?.conversationId).map(item=><option key={item.conversationId} value={item.conversationId}>{item.title||item.displayName}</option>)}</select><button onClick={()=>void forwardMessage(message.id)} disabled={!forwardTarget} className="rounded border border-white/15 px-2 py-1 text-[9px] disabled:opacity-40">Send</button></div>}</div></div>)}{messages.length === 0 && <div className="grid min-h-64 place-items-center text-center"><div><MessageCircle className="mx-auto mb-2 size-6 text-white/25" /><p className="text-sm text-white/50">Say hey.</p><p className="mt-1 text-xs text-white/30">This is the start of something.</p></div></div>}<div ref={messageEnd} /></div>
              <div className="border-t border-white/[.07] p-3">{conversationMeta?.requestStatus==='declined'&&conversationMeta.requestSenderId===home.me.id?<p className="text-center text-[10px] text-white/35">This message request was declined.</p>:conversationMeta?.requestStatus==='pending'&&conversationMeta.requestRecipientId===home.me.id?<p className="text-center text-[10px] text-white/35">Accept this request to reply.</p>:conversationMeta?.requestStatus==='pending'&&conversationMeta.requestSenderId===home.me.id&&messages.some(message=>message.mine)?<p className="text-center text-[10px] text-white/35">Your introduction was sent. Waiting for a response.</p>:<>{replyingTo&&<div className="mb-2 flex items-center justify-between rounded-lg bg-white/[.04] px-3 py-2 text-[10px] text-white/55"><span>Replying to a message</span><button onClick={()=>{setReplyingTo(null);setMessageDraft('')}}>Cancel</button></div>}<div className="flex items-end gap-2"><button onClick={() => messageInput.current?.click()} title="Attach image or voice message" className="grid size-10 shrink-0 place-items-center rounded-xl text-white/45 hover:bg-white/[.06]"><ImagePlus className="size-4" /></button><input ref={messageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,audio/aac,audio/flac,audio/webm,video/mp4,video/webm" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void sendMessage(file); event.target.value = '' }} /><input value={messageDraft} onChange={event => { setMessageDraft(event.target.value); if (conversation && event.target.value.trim() && Date.now()-typingSentAt.current>2500) { typingSentAt.current=Date.now(); void socialAction({action:'typing',conversationId:conversation.conversationId}).catch(()=>undefined) } }} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendMessage() } }} maxLength={2000} placeholder="Message…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black px-3 py-3 text-sm outline-none placeholder:text-white/25" /><button disabled={busy || !messageDraft.trim()} onClick={() => void sendMessage()} className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-black disabled:opacity-35"><Send className="size-4" /></button></div><p className="mt-2 px-1 text-[9px] text-white/25">Images, videos and voice messages up to 10 MB · messages refresh automatically</p></>}</div>
            </div> ) : (<><div className="flex gap-1 border-b border-white/[.06] p-2">{(['all','unread','pinned','groups'] as const).map(filter=><button key={filter} onClick={()=>setInboxFilter(filter)} className={'rounded-md px-3 py-1.5 text-[10px] capitalize '+(inboxFilter===filter?'bg-white/[.1] text-white':'text-white/40 hover:text-white')}>{filter}</button>)}</div><div className="divide-y divide-white/[.06]">{filteredInbox.map(item => <button key={item.conversationId} onClick={() => { setConversation(item); setMessages([]); setConversationMeta(null); setParticipants([]) }} className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-white/[.04]">{avatar(item)}<span className="min-w-0 flex-1"><span className="flex items-center gap-2 text-sm font-semibold">{item.displayName}<span className="text-[10px] font-normal text-white/35">{(item.isGroup ?? (Number(item.participantCount ?? 2) > 2)) ? item.participantCount + ' members' : '@' + item.username}</span>{item.pinnedAt && <span className="text-[9px] text-white/35">PINNED</span>}{item.requestStatus==='pending'&&<span className="rounded-full border border-amber-200/20 px-1.5 py-0.5 text-[9px] text-amber-100">REQUEST</span>}</span><span className="mt-1 block truncate text-xs text-white/40">{item.lastMessage || (item.lastMediaAssetId ? 'Photo' : 'Start chatting')}</span></span><span className="flex flex-col items-end gap-1">{item.lastMessageAt && <span className="text-[9px] text-white/30">{timeAgo(item.lastMessageAt)}</span>}{Number(item.unread) > 0 && <span className="grid size-5 place-items-center rounded-full bg-white text-[10px] font-bold text-black">{item.unread}</span>}</span></button>)}{filteredInbox.length === 0 && <div className="px-6 py-16 text-center"><MessageCircle className="mx-auto mb-3 size-6 text-white/25" /><p className="text-sm font-semibold">No messages yet</p><p className="mt-1 text-xs text-white/35">Start a conversation by entering someone's username above.</p></div>}</div></>)}
          </div>}
          {notice && <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.04] px-4 py-3 text-xs text-white/70"><span>{notice}</span><button onClick={() => setNotice('')}><X className="size-4" /></button></div>}
        </section>

        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <div className="flex items-center justify-between"><p className="text-sm font-semibold">Messages</p><button onClick={() => setTab('messages')} className="text-[10px] text-white/40 hover:text-white">Open inbox ↗</button></div>
            <div className="overflow-hidden rounded-2xl border border-white/[.09] bg-white/[.025]">
              {home.inbox.slice(0, 7).map(item => <button key={item.conversationId} onClick={() => { setConversation(item); setTab('messages'); setConversationMeta(null); setParticipants([]) }} className="flex w-full items-center gap-3 border-b border-white/[.05] px-3 py-3 text-left last:border-0 hover:bg-white/[.04]">{avatar(item, 'size-9')}<span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{item.displayName}</span><span className="mt-0.5 block truncate text-[10px] text-white/35">{item.lastMessage || 'Send a message'}</span></span>{Number(item.unread) > 0 && <span className="size-1.5 rounded-full bg-white" />}</button>)}
              {home.inbox.length === 0 && <div className="p-5 text-center text-xs text-white/35">Your DMs will show up here.</div>}
            </div>
            <div className="rounded-2xl border border-white/[.08] p-4"><div className="flex items-center gap-2 text-xs font-semibold"><ShieldBan className="size-3.5 text-white/45" /> Your space, your rules</div><p className="mt-2 text-[11px] leading-5 text-white/35">Block anyone from their post or chat. Keep personal details private, and only share media you're comfortable posting.</p><Link to="/privacy" className="mt-3 inline-flex items-center gap-1 text-[10px] text-white/55 hover:text-white">Privacy & safety <ArrowUpRight className="size-3" /></Link></div>
          </div>
        </aside>
      </div>

      {storyIndex !== null && activeStory && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/95 p-3 backdrop-blur-xl" role="dialog" aria-modal="true" aria-label="Story viewer"><button onClick={() => setStoryIndex(null)} className="absolute right-5 top-5 z-10 rounded-full bg-white/10 p-2"><X className="size-5" /></button><button onClick={() => storyStep(-1)} aria-label="Previous story" className="absolute left-3 top-1/2 z-10 rounded-full bg-white/10 p-2 sm:left-8"><ChevronLeft className="size-6" /></button><div className="relative flex h-[min(82vh,780px)] w-full max-w-[440px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#101010] shadow-2xl"><div className="absolute left-3 right-3 top-3 z-10 flex gap-1">{currentStories.map(story => <span key={story.id} className="h-0.5 flex-1 rounded-full bg-white/30"><span className="block h-full rounded-full bg-white" style={{ width: story.id === activeStory.id ? '100%' : '0%' }} /></span>)}</div><div className="relative flex items-center gap-2 px-4 pb-3 pt-7">{avatar(activeStory, 'size-8')}<span className="text-xs font-semibold">{activeStory.displayName}</span><span className="text-[10px] text-white/45">{timeAgo(activeStory.createdAt)}</span></div><img src={mediaUrl(activeStory.mediaAssetId)} alt="Story" className="min-h-0 flex-1 bg-black object-contain" />{activeStory.caption && <p className="p-4 text-sm">{activeStory.caption}</p>}<div className="px-4 pb-4 text-[10px] text-white/35">{activeStory.views} views · 24-hour story</div></div><button onClick={() => storyStep(1)} aria-label="Next story" className="absolute right-3 top-1/2 z-10 rounded-full bg-white/10 p-2 sm:right-8"><ChevronRight className="size-6" /></button></div>}
    </main>
  )
}
