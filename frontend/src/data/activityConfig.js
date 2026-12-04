import {
  Armchair,
  BedDouble,
  CircleDot,
  Footprints,
  LogIn,
  LogOut,
  PersonStanding,
  TriangleAlert,
} from 'lucide-react'

export const activities = [
  { key: 'EMPTY', label: 'Empty', icon: CircleDot, color: '#8c9aa3' },
  { key: 'LYING', label: 'Lying', icon: BedDouble, color: '#7397a6' },
  { key: 'SIT', label: 'Sit', icon: Armchair, color: '#c59252' },
  { key: 'SIT-DOWN', label: 'Sit-down', icon: LogOut, color: '#cf8b65' },
  { key: 'STAND', label: 'Stand', icon: PersonStanding, color: '#5a9c85' },
  { key: 'STAND-UP', label: 'Stand-up', icon: LogIn, color: '#4e88a5' },
  { key: 'WALK', label: 'Walk', icon: Footprints, color: '#2f7f75' },
  { key: 'FALL', label: 'Fall', icon: TriangleAlert, color: '#c65d4f' },
  { key: 'NOTHING', label: 'Nothing', icon: CircleDot, color: '#a2aaa8' },
  { key: 'ROTATION', label: 'Rotation', icon: CircleDot, color: '#8a79a8' },
  { key: 'JUMP', label: 'Jump', icon: PersonStanding, color: '#d17b55' },
  { key: 'WAVE', label: 'Wave', icon: PersonStanding, color: '#588da2' },
  { key: 'LIE-DOWN', label: 'Lie down', icon: BedDouble, color: '#7397a6' },
  { key: 'PICK-UP', label: 'Pick up', icon: CircleDot, color: '#b28a5a' },
]

export const activityMap = Object.fromEntries(activities.map((activity) => [activity.key, activity]))

const modelActivityAliases = {
  empty: 'EMPTY',
  nothing: 'NOTHING',
  walk: 'WALK',
  rotation: 'ROTATION',
  jump: 'JUMP',
  wave: 'WAVE',
  lie_down: 'LIE-DOWN',
  pick_up: 'PICK-UP',
  sit_down: 'SIT-DOWN',
  stand_up: 'STAND-UP',
}

export const getActivity = (key) => activityMap[key] ?? activityMap[modelActivityAliases[String(key).toLowerCase()]] ?? activityMap.EMPTY
