import { useSelector as select, useDispatch as dispatch } from 'react-redux'
import type { store } from './store'

export const useSelector = select.withTypes<ReturnType<typeof store.getState>>()
export const useDispatch = dispatch.withTypes<typeof store.dispatch>()
