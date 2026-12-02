import {
  AtSign, AudioLines, Camera, Clapperboard, Cloud, CodeXml, Gamepad2, Globe,
  MessageCircle, MonitorPlay, Music2, Radio, type LucideIcon,
} from 'lucide-react'

const map: Record<string, LucideIcon> = {
  github: CodeXml, GitHub: CodeXml,
  roblox: Gamepad2, Roblox: Gamepad2,
  discord: MessageCircle, Discord: MessageCircle,
  youtube: MonitorPlay, YouTube: MonitorPlay,
  twitch: Radio, Twitch: Radio,
  instagram: Camera, Instagram: Camera,
  x: AtSign, X: AtSign,
  tiktok: Clapperboard, TikTok: Clapperboard,
  spotify: Music2, Spotify: Music2,
  soundcloud: AudioLines, SoundCloud: AudioLines,
  bluesky: Cloud, Bluesky: Cloud,
  email: AtSign,
}

export function LinkIcon({ platform, className }: { platform: string; className?: string }) {
  const Icon = map[platform] ?? Globe
  return <Icon className={className} aria-hidden="true" />
}
