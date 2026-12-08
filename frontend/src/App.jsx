import { Route, Routes } from 'react-router-dom'
import SignUp from './pages/SignUp'
import SignIn from './pages/SignIn'
import ForgotPassword from './pages/ForgotPassword'
import Home from './pages/Home'
import RestaurantDetails from './pages/RestaurantDetails'
import useGetCurrentUser from './hooks/useGetCurrentUser'

function App() {
  useGetCurrentUser()
  return (
    <Routes>
      <Route path='/' element={<Home/>}></Route>
      <Route path='/restaurant/:id' element={<RestaurantDetails/>}></Route>
      <Route path='/signup' element={<SignUp/>}></Route>
      <Route path='/signin' element={<SignIn/>}></Route>
      <Route path='/forgot-password' element={<ForgotPassword/>}></Route>      
    </Routes>
  ) 
}

export default App

