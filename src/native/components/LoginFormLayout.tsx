import React, {useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode} from 'react';
import {Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, type StyleProp, type ViewStyle} from 'react-native';

function webViewport() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const viewport=window.visualViewport;
  return {height:viewport?.height ?? window.innerHeight, top:viewport?.offsetTop ?? 0};
}

export function LoginFormLayout({children, contentContainerStyle}: {
  children: ReactNode; contentContainerStyle: StyleProp<ViewStyle>;
}) {
  const mobile = Platform.OS === 'ios' || Platform.OS === 'android';
  const [keyboardVisible, setKeyboardVisible] = useState(() => mobile && Keyboard.isVisible());
  const [viewport, setViewport] = useState(webViewport);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY=useRef(0), frame=useRef<number|null>(null);
  const mounted=useRef(true);

  const revealFocusedInput=useCallback(()=>{
    if(frame.current!==null)cancelAnimationFrame(frame.current);
    frame.current=requestAnimationFrame(()=>{
      frame.current=null;
      if(!mounted.current)return;
      if(Platform.OS==='web'){
        const node=scroll.current?.getScrollableNode() as HTMLElement | undefined;
        const input=document.activeElement;
        if(!node||!(input instanceof HTMLElement)||!node.contains(input)||!input.matches('input,textarea'))return;
        const bounds=node.getBoundingClientRect(), field=input.getBoundingClientRect();
        const visible=webViewport()!;
        const top=Math.max(bounds.top,visible.top)+16;
        const bottom=Math.min(bounds.bottom,visible.top+visible.height)-16;
        const delta=field.bottom>bottom?field.bottom-bottom:field.top<top?field.top-top:0;
        if(delta)scroll.current?.scrollTo({y:Math.max(0,node.scrollTop+delta),animated:true});
      }else if(Platform.OS==='android'){
        const input=TextInput.State.currentlyFocusedInput();
        if(!input||!scroll.current)return;
        scroll.current.measureInWindow((_x,y,_width,height)=>{
          input.measureInWindow((_inputX,inputY,_inputWidth,inputHeight)=>{
            if(!mounted.current||TextInput.State.currentlyFocusedInput()!==input)return;
            const bottom=y+height-16,top=y+16;
            const delta=inputY+inputHeight>bottom?inputY+inputHeight-bottom:inputY<top?inputY-top:0;
            if(delta)scroll.current?.scrollTo({y:Math.max(0,scrollY.current+delta),animated:true});
          });
        });
      }
    });
  },[]);

  useEffect(()=>{
    mounted.current=true;
    return()=>{mounted.current=false;if(frame.current!==null)cancelAnimationFrame(frame.current);};
  },[]);

  useEffect(() => {
    if (!mobile) return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => {
      setKeyboardVisible(true);revealFocusedInput();
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      setKeyboardVisible(false);scroll.current?.scrollTo({y:0,animated:false});
    });
    return () => { show.remove(); hide.remove(); };
  }, [mobile,revealFocusedInput]);

  useEffect(()=>{
    if(Platform.OS!=='web')return;
    const update=()=>{
      const next=webViewport();
      setViewport(old=>old?.height===next?.height&&old?.top===next?.top?old:next);
      revealFocusedInput();
    };
    const visual=window.visualViewport;
    window.addEventListener('resize',update);
    visual?.addEventListener('resize',update);
    visual?.addEventListener('scroll',update);
    update();
    return()=>{
      window.removeEventListener('resize',update);
      visual?.removeEventListener('resize',update);
      visual?.removeEventListener('scroll',update);
    };
  },[revealFocusedInput]);

  // Android ya reduce la ventana con softwareKeyboardLayoutMode: resize.
  // Restar otra vez la altura del teclado puede encoger el formulario dos veces.
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    style={[styles.wrapper,viewport&&{flexGrow:0,flexShrink:0,flexBasis:'auto',height:viewport.height,top:viewport.top}]}>
    <ScrollView
      ref={scroll}
      testID="login-scroll"
      style={styles.wrapper}
      contentContainerStyle={[contentContainerStyle,styles.centered,mobile&&keyboardVisible&&styles.raised]}
      onFocus={revealFocusedInput}
      onLayout={revealFocusedInput}
      onContentSizeChange={revealFocusedInput}
      onScroll={event=>{scrollY.current=event.nativeEvent.contentOffset.y;}}
      scrollEventThrottle={32}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={mobile ? 'on-drag' : 'none'}
      showsVerticalScrollIndicator={false}
    >{children}</ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  wrapper: {flex: 1,minHeight:0},
  centered: {flexGrow:1,justifyContent: 'center'},
  raised: {justifyContent: 'flex-start'},
});
