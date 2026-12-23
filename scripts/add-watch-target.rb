# Coloca o app do Apple Watch (pasta ios-watch) dentro do projeto do iPhone.
# Roda no Mac do GitHub depois do "expo prebuild" e antes do "pod install".
require 'xcodeproj'
require 'json'
require 'fileutils'

NOME = 'FlowritmoWatch'
raiz = File.expand_path('..', __dir__)
expo = JSON.parse(File.read(File.join(raiz, 'app.json')))['expo']
projeto = Xcodeproj::Project.open(Dir[File.join(raiz, 'ios/*.xcodeproj')].first)
abort 'alvo do relógio já existe' if projeto.targets.any? { |t| t.name == NOME }
principal = projeto.targets.find { |t| t.product_type == 'com.apple.product-type.application' }

destino = File.join(raiz, 'ios', NOME)
FileUtils.rm_rf(destino)
FileUtils.cp_r(File.join(raiz, 'ios-watch'), destino)

alvo = projeto.new_target(:application, NOME, :watchos, '10.0', nil, :swift)
grupo = projeto.main_group.new_group(NOME, NOME)
fontes = Dir[File.join(destino, '*.swift')].sort.map { |f| grupo.new_file(File.basename(f)) }
alvo.add_file_references(fontes)
alvo.add_resources([grupo.new_file('Assets.xcassets')])
grupo.new_file('Info.plist')
grupo.new_file('FlowritmoWatch.entitlements')

alvo.build_configurations.each do |c|
  c.build_settings.merge!(
    'PRODUCT_NAME' => NOME,
    'PRODUCT_BUNDLE_IDENTIFIER' => "#{expo['ios']['bundleIdentifier']}.watchkitapp",
    'INFOPLIST_FILE' => "#{NOME}/Info.plist",
    'GENERATE_INFOPLIST_FILE' => 'NO',
    'CODE_SIGN_ENTITLEMENTS' => "#{NOME}/FlowritmoWatch.entitlements",
    'CODE_SIGN_STYLE' => 'Automatic',
    'ASSETCATALOG_COMPILER_APPICON_NAME' => 'AppIcon',
    'ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME' => 'AccentColor',
    'MARKETING_VERSION' => expo['version'],
    'CURRENT_PROJECT_VERSION' => expo['ios']['buildNumber'].to_s,
    'SDKROOT' => 'watchos',
    'SUPPORTED_PLATFORMS' => 'watchos watchsimulator',
    'WATCHOS_DEPLOYMENT_TARGET' => '10.0',
    'TARGETED_DEVICE_FAMILY' => '4',
    'SWIFT_VERSION' => '5.0',
    'SWIFT_STRICT_CONCURRENCY' => 'minimal',
    'SWIFT_EMIT_LOC_STRINGS' => 'NO',
    'SKIP_INSTALL' => 'YES',
    'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks'],
    'ENABLE_USER_SCRIPT_SANDBOXING' => 'NO'
  )
end

# o app do relógio viaja dentro do app do iPhone
principal.add_dependency(alvo)
fase = principal.new_copy_files_build_phase('Embed Watch Content')
fase.dst_subfolder_spec = '16'
fase.dst_path = '$(CONTENTS_FOLDER_PATH)/Watch'
item = fase.add_file_reference(alvo.product_reference)
item.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

# iPhone só (antes isso ia na linha de comando, mas lá valeria também para o relógio)
projeto.targets.each do |t|
  next if t == alvo
  t.build_configurations.each { |c| c.build_settings['TARGETED_DEVICE_FAMILY'] = '1' }
end

projeto.save
puts "App do relógio #{expo['version']} (#{expo['ios']['buildNumber']}) incluído em #{File.basename(projeto.path)}"
