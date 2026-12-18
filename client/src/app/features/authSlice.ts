import type { Account, Session } from '../../types'
import type { PayloadAction } from '@reduxjs/toolkit'
import { createSlice } from "@reduxjs/toolkit";

interface AuthState {
    token: string | null
    user: Account | null
    loading: boolean
}

const initialState: AuthState = { token: null, user: null, loading: true }

const authSlice = createSlice({
    name: "auth",
    initialState,
    reducers: {
        login: (state, action: PayloadAction<Session>)=> {
            state.token = action.payload.token
            state.user = action.payload.user
        },
        logout: (state)=> {
            state.token = null
            state.user = null
            localStorage.removeItem('token')
        },
        setLoading: (state, action: PayloadAction<boolean>)=>{
            state.loading = action.payload
        }
    }
})

export const {login, logout, setLoading} = authSlice.actions

export default authSlice.reducer
