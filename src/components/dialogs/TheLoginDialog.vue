<template>
    <v-dialog v-model="showDialog" persistent :width="400">
        <panel :title="$t('Login.Headline')" :icon="mdiLock" card-class="the-login-dialog" :margin-bottom="false">
            <v-card-text class="pt-5">
                <v-form @submit.prevent="submit">
                    <v-text-field
                        v-model="password"
                        autofocus
                        type="password"
                        autocomplete="current-password"
                        :label="$t('Login.Password')"
                        :error-messages="errorMessage"
                        @input="errorMessage = null" />
                    <div v-if="hint" class="text-caption mb-3">{{ $t('Login.Hint', { hint }) }}</div>
                    <v-btn block color="primary" type="submit" :loading="loading" :disabled="!password.length">
                        {{ $t('Login.Unlock') }}
                    </v-btn>
                </v-form>
            </v-card-text>
        </panel>
    </v-dialog>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import ThemeMixin from '@/components/mixins/theme'
import Panel from '@/components/ui/Panel.vue'
import { mdiLock } from '@mdi/js'

@Component({
    components: {
        Panel,
    },
})
export default class TheLoginDialog extends Mixins(BaseMixin, ThemeMixin) {
    mdiLock = mdiLock

    password = ''
    loading = false
    errorMessage: string | null = null
    hint = ''

    get showDialog() {
        return true
    }

    async mounted(): Promise<void> {
        // best-effort - an admin who never set a hint (the default) just
        // sees no hint, and a request that fails for any reason shouldn't
        // block the actual login form from working
        try {
            this.hint = await this.$store.dispatch('auth/fetchHint')
        } catch {
            this.hint = ''
        }

        // Lets an admin share a one-click login link (e.g.
        // https://printer.example.com/?password=xxx). Scrubbed from the
        // address bar immediately, before the login request even goes out,
        // so it doesn't linger in browser history or get shared again by
        // accident if the page is reloaded or the URL is copied - whether
        // the login itself succeeds or fails.
        const params = new URLSearchParams(window.location.search)
        const urlPassword = params.get('password')
        if (urlPassword) {
            params.delete('password')
            const query = params.toString()
            const newUrl = window.location.pathname + (query ? `?${query}` : '') + window.location.hash
            window.history.replaceState({}, '', newUrl)

            this.password = urlPassword
            await this.submit()
        }
    }

    async submit(): Promise<void> {
        if (!this.password.length) return

        this.loading = true
        this.errorMessage = null

        try {
            await this.$store.dispatch('auth/login', { password: this.password })

            // a fresh page load re-runs the whole boot sequence with the new
            // token, which is simpler and safer than re-driving an already
            // partially initialized socket/store by hand
            window.location.reload()
        } catch {
            this.errorMessage = this.$t('Login.WrongPassword').toString()
            this.password = ''
            this.loading = false
        }
    }
}
</script>
