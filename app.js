import { BaseApp } from '@zeppos/zml/base-app'
import { LOJA } from './lib/variante'

const app = { globalData: {}, onCreate() {}, onDestroy() {} }
App(LOJA ? app : BaseApp(app))
