import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BookOpen, CalendarDays, CheckCircle2, ChevronRight, ClipboardList, CreditCard, GraduationCap, Layers3, LayoutDashboard, Menu, MessageSquare, Search, Trophy, Users, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { roles } from '../../data/mockData'
import { useAuth } from '../../context/AuthContext'
import { listNoticesApi } from '../../api/notices.api'

const nav = {
  principal: [['Overview','overview'],['Students','students'],['Teachers','teachers'],['Parents','parents'],['Class Structure','class-structure'],['Timetable','timetable'],['Attendance','attendance'],['Fees','fees'],['Exam Management','exams'],['Notices','notices'],['Chat','chat']],
  teacher: [['Overview','overview'],['My Classes','classes'],['Chapters','chapters'],['Timetable','timetable'],['My Attendance','attendance'],['Homework','homework'],['Exams & Question Bank','exams'],['Notices','notices'],['Chat','chat']],
  student: [['Overview','overview'],["Today's Lectures",'timetable'],['Attendance','attendance'],['Homework','homework'],['Exams','exams'],['Notices','notices'],['Chat','chat']],
  parent: [['Overview','overview'],['My Children','children'],['Fees','fees'],['Attendance','attendance'],['Exams & Reports','exams'],['Notices','notices'],['Timetable','timetable'],['Chat','chat']],
}
const icons = { overview:LayoutDashboard, students:Users, teachers:Users, parents:Users, 'class-structure':Layers3, timetable:CalendarDays, attendance:CheckCircle2, fees:CreditCard, results:Trophy, exams:ClipboardList, notices:MessageSquare, classes:BookOpen, chapters:BookOpen, homework:ClipboardList, children:Users, chat:MessageSquare }

const Avatar = ({ user, className = 'avatar' }) => user?.avatarUrl ? <img className={className + ' avatar-image'} src={user.avatarUrl} alt={user.name || 'Profile'} /> : <span className={className}>{(user?.name || 'U').charAt(0).toUpperCase()}</span>

export default function AppLayout({ children }) {
  const { role: routeRole } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [notifications,setNotifications] = useState([])
  const [notificationOpen,setNotificationOpen] = useState(false)
  const [notificationLoading,setNotificationLoading] = useState(false)
  const role = user?.role && roles[user.role] ? user.role : (roles[routeRole] ? routeRole : 'student')
  const [mobileNav,setMobileNav] = useState(false)
  const [search,setSearch] = useState('')
  const [profileOpen,setProfileOpen] = useState(false)
  const [sidebarProfileOpen,setSidebarProfileOpen] = useState(false)
  const profileMenuRef = useRef(null)
  const sidebarProfileRef = useRef(null)
  const info = roles[role]
  const [now, setNow] = useState(() => new Date())
  const firstName = user?.name?.trim().split(/\s+/)[0] || info.label
  const hour = now.getHours()
  const greeting = hour >= 5 && hour < 12
    ? 'Good morning'
    : hour >= 12 && hour < 17
      ? 'Good afternoon'
      : hour >= 17 && hour < 21
        ? 'Good evening'
        : 'Good night'
  const formattedDate = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now)
  const currentKey = location.pathname.split('/')[2] || 'overview'
  const pageLabel = nav[role].find(x => x[1] === currentKey)?.[0] || 'Overview'
  const filtered = useMemo(() => search, [search])
  const go = key => { navigate(`/${role}/${key}`); setMobileNav(false) }
  const signOut = () => { setProfileOpen(false); setSidebarProfileOpen(false); setNotificationOpen(false); logout(); navigate('/login', { replace:true }) }
  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 60 * 1000)
    return () => window.clearInterval(clock)
  }, [])
  useEffect(() => {
    let active = true
    if (!user) return undefined
    setNotificationLoading(true)
    listNoticesApi(localStorage.getItem('classleaf_auth_token')).then(result => {
      if (active) setNotifications((result.notices || []).slice(0, 5))
    }).catch(() => {
      if (active) setNotifications([])
    }).finally(() => { if (active) setNotificationLoading(false) })
    return () => { active = false }
  }, [user, location.pathname])
  useEffect(() => {
    if (!profileOpen && !sidebarProfileOpen) return undefined

    const handleOutsidePointer = event => {
      if (!(profileMenuRef.current && profileMenuRef.current.contains(event.target)) && !(sidebarProfileRef.current && sidebarProfileRef.current.contains(event.target))) {
        setProfileOpen(false)
        setSidebarProfileOpen(false)
      }
    }
    const handleEscape = event => {
      if (event.key === 'Escape') { setProfileOpen(false); setSidebarProfileOpen(false) }
    }

    document.addEventListener('pointerdown', handleOutsidePointer)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [profileOpen, sidebarProfileOpen])
  const openNotice = () => { setNotificationOpen(false); navigate(`/${role}/notices`) }
  const notificationDate = value => new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value))

  return <div className="app-shell">
    <aside className={'sidebar ' + (mobileNav ? 'open' : '')}>
      <div className="brand"><div className="brand-mark"><GraduationCap size={21}/></div><div><strong>ClassLeaf</strong><span>Tuition management</span></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X size={18}/></button></div>
      <div className="role-switcher"><span>YOUR ROLE</span><div className="role-fixed"><strong>{info.label}</strong><small>{info.color}</small></div></div>
      <nav><div className="nav-caption">WORKSPACE</div>{nav[role].map(([label,key])=>{const Icon=icons[key]||LayoutDashboard;return <NavLink key={key} to={`/${role}/${key}`} onClick={()=>setMobileNav(false)} className={({isActive})=>'nav-item '+(isActive?'active':'')}><Icon size={17}/><span>{label}</span><ChevronRight size={14}/></NavLink>})}</nav>
      <div className="sidebar-bottom"><div className="profile-menu sidebar-profile-menu" ref={sidebarProfileRef}><button className="sidebar-profile" onClick={()=>setSidebarProfileOpen(v=>!v)} aria-expanded={sidebarProfileOpen}><Avatar user={user}/><div><strong>{user?.name || info.label}</strong><span>{info.label}</span></div><ChevronRight size={15}/></button>{sidebarProfileOpen && <div className="profile-dropdown sidebar-profile-dropdown"><div className="profile-dropdown-head"><Avatar user={user}/><div><strong>{user?.name || info.label}</strong><span>{user?.email || info.label}</span></div></div><div className="profile-dropdown-divider"/><Link to="/profile" onClick={()=>setSidebarProfileOpen(false)}>Edit your profile</Link><button onClick={signOut}>Logout</button></div>}</div></div>
    </aside>
    {mobileNav && <button className="sidebar-backdrop" onClick={()=>setMobileNav(false)} aria-label="Close navigation"/>}
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setMobileNav(true)}><Menu size={20}/></button><div className="breadcrumb"><Link to={`/${role}/overview`}>ClassLeaf</Link><ChevronRight size={13}/><strong>{pageLabel}</strong></div><div className="topbar-actions"><div className="search"><Search size={16}/><input value={filtered} onChange={e=>setSearch(e.target.value)} placeholder="Search students, classes..."/></div><div className="notification-menu">
  <button className={'icon-button notification-button ' + (notificationOpen ? 'active' : '')} onClick={()=>setNotificationOpen(v=>!v)} aria-label="Open notifications">
    <Bell size={18}/>{notifications.length>0&&<i/>}
  </button>
  {notificationOpen&&<div className="notification-dropdown">
    <div className="notification-dropdown-head">
      <div><strong>Notifications</strong><span>{notifications.length ? `${notifications.length} recent notice${notifications.length===1?'':'s'}` : 'No new notices'}</span></div>
      <button onClick={openNotice}>View all</button>
    </div>
    <div className="notification-dropdown-list">
      {notificationLoading ? <div className="notification-dropdown-state">Loading notifications...</div> :
       notifications.length ? notifications.map(notice=><button className="notification-item" key={notice.id} onClick={()=>openNotice()}>
         <span className="notification-item-icon"><Bell size={14}/></span>
         <span className="notification-item-body"><strong>{notice.title}</strong><small>{notice.message}</small><time>{notificationDate(notice.createdAt)}</time></span>
         <ChevronRight size={14}/>
       </button>) :
       <div className="notification-dropdown-state"><Bell size={20}/><span>No notifications yet.</span></div>}
    </div>
  </div>}
</div><div className="profile-menu" ref={profileMenuRef}><button className="top-avatar-button" onClick={()=>setProfileOpen(v=>!v)} aria-label="Open profile menu"><Avatar user={user} className="top-avatar"/></button>{profileOpen && <div className="profile-dropdown"><div className="profile-dropdown-head"><Avatar user={user}/><div><strong>{user?.name || info.label}</strong><span>{user?.email || info.label}</span></div></div><div className="profile-dropdown-divider"/><Link to="/profile" onClick={()=>setProfileOpen(false)}>Edit your profile</Link><button onClick={signOut}>Logout</button></div>}</div></div></header>
      <div className="content"><div className="role-banner"><div><span className="eyebrow">{role==='principal'?'ADMINISTRATION':role.toUpperCase()}</span><h1>{greeting}, {firstName}.</h1><p>{({principal:'Everything happening across your tuition centre, in one calm view.',teacher:'Manage your chapters, lectures, attendance and student work.',student:'Your lectures, attendance, homework and results are all here.',parent:'Stay connected with your child’s learning and school updates.'})[role]}</p></div><div className="date-chip"><CalendarDays size={16}/><span>{formattedDate}</span></div></div>{children || <Outlet context={{role,search,setSearch,go}}/>}</div>
    </main>
  </div>
}